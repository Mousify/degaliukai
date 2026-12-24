import { RawFuelPrice, SourceStatus, Station } from '../types';
import { fetchWithRetry } from '../utils';

export interface PigiausiasKurasResult {
  stations: Station[];
  prices: RawFuelPrice[];
  status: SourceStatus;
}

const BRAND_COLORS: Record<string, string> = {
  'Circle K': '#E11414',
  'Neste': '#005EA5',
  'Viada': '#E5A200',
  'Orlen': '#C8102E',
  'Baltic Petroleum': '#0284C7',
  'Emsi': '#8B5CF6',
  'Saurida': '#EA580C',
  'Jozita': '#059669',
  'Alauša': '#0D9488',
  'Stateta': '#2563EB',
  'Takuras': '#D97706',
  'Skulas': '#475569',
  'Trevena': '#0284C7'
};

function normalizeBrand(raw?: string): string {
  if (!raw) return 'Nepriklausoma';
  const b = raw.trim();
  const l = b.toLowerCase();
  if (l.includes('circle')) return 'Circle K';
  if (l.includes('neste')) return 'Neste';
  if (l.includes('viada')) return 'Viada';
  if (l.includes('orlen')) return 'Orlen';
  if (l.includes('baltic')) return 'Baltic Petroleum';
  if (l.includes('emsi')) return 'Emsi';
  if (l.includes('saurida')) return 'Saurida';
  if (l.includes('jozita')) return 'Jozita';
  if (l.includes('alau')) return 'Alauša';
  if (l.includes('stateta')) return 'Stateta';
  if (l.includes('takuras')) return 'Takuras';
  if (l.includes('skulas')) return 'Skulas';
  if (l.includes('trevena')) return 'Trevena';
  return b;
}

function cleanCity(municipality?: string): string {
  if (!municipality) return 'Lietuva';
  return municipality.replace(/\s*(sav\.?|r\.|m\.)/gi, '').trim() || 'Lietuva';
}

function toIsoDate(raw?: string | null, fallbackIso = new Date().toISOString()): string {
  if (!raw) return fallbackIso;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return `${raw}T12:00:00Z`;
  const d = new Date(raw);
  return isNaN(d.getTime()) ? fallbackIso : d.toISOString();
}

// 30-min in-memory cache with stale-while-error fallback
let cachedResult: PigiausiasKurasResult | null = null;
let cachedAt = 0;
const CACHE_TTL_MS = 30 * 60 * 1000;

/**
 * Fetches ~786 Lithuanian fuel stations (including b95, b98, diesel, lpg, opening hours, and ratings)
 * from pigiausiaskuras.lt WordPress REST API.
 */
export async function fetchPigiausiasKurasStations(): Promise<PigiausiasKurasResult> {
  const now = Date.now();
  if (cachedResult && now - cachedAt < CACHE_TTL_MS) {
    return cachedResult;
  }

  const startTime = Date.now();
  const url = 'https://www.pigiausiaskuras.lt/wp-json/pigiausiaskuras/v1/stations?limit=1500';
  const nowIso = new Date().toISOString();

  const sourceStatus: SourceStatus = {
    id: 'pigiausiaskuras-lt',
    name: 'PigiausiasKuras.lt API',
    description: 'Lietuvos degalinių kainos (95, 98, dyzelinas, LPG), darbo laikas ir įvertinimai',
    type: 'live_station',
    status: 'online',
    stationsCount: 0,
    lastChecked: nowIso
  };

  try {
    const res = await fetchWithRetry(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept': 'application/json',
        'Accept-Language': 'lt-LT,lt;q=0.9,en;q=0.8'
      },
      next: { revalidate: 1800 }
    }, 2, 300, 10000);

    sourceStatus.latencyMs = Date.now() - startTime;

    if (!res.ok) {
      if (cachedResult) return { ...cachedResult, status: { ...cachedResult.status, status: 'degraded', errorMessage: `HTTP ${res.status} (naudojama talpykla)` } };
      sourceStatus.status = 'degraded';
      sourceStatus.errorMessage = `HTTP ${res.status}`;
      return { stations: [], prices: [], status: sourceStatus };
    }

    const json = await res.json();
    const items: any[] = Array.isArray(json?.data) ? json.data : [];

    const stations: Station[] = [];
    const prices: RawFuelPrice[] = [];
    const maxAgeMs = 14 * 24 * 60 * 60 * 1000; // Only push observations <= 14 days old into estimator

    for (const item of items) {
      const lat = typeof item.lat === 'number' ? item.lat : parseFloat(item.lat);
      const lng = typeof item.lng === 'number' ? item.lng : parseFloat(item.lng);
      if (isNaN(lat) || isNaN(lng) || lat < 53.5 || lat > 56.6 || lng < 20.5 || lng > 27.0) continue;

      const brand = normalizeBrand(item.brand || item.name || item.company);
      const address = item.address || item.municipality || 'Lietuva';
      const city = cleanCity(item.municipality);
      const stationId = `pk-${item.id || `${lat.toFixed(4)}-${lng.toFixed(4)}`}`;
      const updatedAt = toIsoDate(item.updated_at, nowIso);
      const isFresh = (now - new Date(updatedAt).getTime()) <= maxAgeMs;

      const p95 = item.prices?.b95 != null ? Number(item.prices.b95) : undefined;
      const p98 = item.prices?.b98 != null ? Number(item.prices.b98) : undefined;
      const pdiesel = item.prices?.diesel != null ? Number(item.prices.diesel) : undefined;
      const plpg = item.prices?.lpg != null ? Number(item.prices.lpg) : undefined;

      const stationPrices: Station['prices'] = {};
      const amenities: string[] = [];
      if (typeof item.hours === 'string' && /24/i.test(item.hours)) {
        amenities.push('24_hours');
      }

      const addFuel = (
        fuelType: 'gasoline_95' | 'gasoline_98' | 'diesel' | 'lpg',
        val: number | undefined,
        min: number,
        max: number
      ) => {
        if (val == null || isNaN(val) || val < min || val > max) return;
        stationPrices[fuelType] = {
          price: val,
          currency: 'EUR',
          source: 'PigiausiasKuras.lt',
          updatedAt,
          alternativePrices: []
        };
        if (isFresh) {
          prices.push({
            stationId,
            brand,
            name: item.name || `${brand} ${address}`,
            address,
            lat,
            lng,
            fuelType,
            pricePerLiter: val,
            currency: 'EUR',
            sourceName: 'PigiausiasKuras.lt',
            sourceUpdatedAt: updatedAt,
            fetchedAt: nowIso
          });
        }
      };

      addFuel('gasoline_95', p95, 1.35, 2.80);
      addFuel('gasoline_98', p98, 1.40, 2.95);
      addFuel('diesel', pdiesel, 1.30, 2.80);
      addFuel('lpg', plpg, 0.50, 1.45);

      const rating = typeof item.rating === 'number' && item.rating > 0 ? item.rating : undefined;
      const reviews = typeof item.reviews === 'number' && item.reviews > 0 ? item.reviews : undefined;
      const hours = typeof item.hours === 'string' && item.hours.trim() ? item.hours.trim() : undefined;

      stations.push({
        id: stationId,
        slug: item.slug || `${brand.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${stationId}`,
        name: item.name || `${brand} ${address}`,
        brand,
        brandColor: BRAND_COLORS[brand] || '#64748B',
        address,
        city,
        county: city,
        lat,
        lng,
        prices: stationPrices,
        amenities,
        primarySource: 'PigiausiasKuras.lt',
        sourcesReported: ['PigiausiasKuras.lt'],
        lastUpdated: updatedAt,
        isStale: !isFresh,
        googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${brand} ${address}`)}`,
        wazeUrl: `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`,
        appleMapsUrl: `https://maps.apple.com/?q=${encodeURIComponent(`${brand} ${address}`)}&ll=${lat},${lng}`,
        rating,
        reviews,
        hours
      });
    }

    sourceStatus.stationsCount = stations.length;
    sourceStatus.lastSuccess = nowIso;

    const result: PigiausiasKurasResult = { stations, prices, status: sourceStatus };
    if (stations.length > 0) {
      cachedResult = result;
      cachedAt = now;
    }
    return result;
  } catch (err: any) {
    sourceStatus.latencyMs = Date.now() - startTime;
    if (cachedResult) {
      return {
        ...cachedResult,
        status: {
          ...cachedResult.status,
          status: 'degraded',
          latencyMs: sourceStatus.latencyMs,
          errorMessage: `${err?.message || 'Klaida'} (naudojama talpykla)`
        }
      };
    }
    sourceStatus.status = 'degraded';
    sourceStatus.errorMessage = err?.message || String(err);
    return { stations: [], prices: [], status: sourceStatus };
  }
}
