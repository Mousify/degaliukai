import { RawFuelPrice, SourceStatus, Station } from '../types';
import { fetchWithRetry } from '../utils';

export interface DegaluSekimasResult {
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

function inferBrandFromCompany(company?: string): string {
  if (!company) return 'Nepriklausoma';
  const c = company.toLowerCase();
  if (c.includes('circle')) return 'Circle K';
  if (c.includes('neste')) return 'Neste';
  if (c.includes('viada')) return 'Viada';
  if (c.includes('orlen')) return 'Orlen';
  if (c.includes('baltic petroleum') || c.includes('bp lt')) return 'Baltic Petroleum';
  if (c.includes('emsi')) return 'Emsi';
  if (c.includes('saurida')) return 'Saurida';
  if (c.includes('jozita')) return 'Jozita';
  if (c.includes('alau')) return 'Alauša';
  if (c.includes('stateta')) return 'Stateta';
  if (c.includes('takuras')) return 'Takuras';
  if (c.includes('skulas')) return 'Skulas';
  if (c.includes('trevena')) return 'Trevena';
  return company.replace(/\b(UAB|AB|MB|IĮ|TŪB|KŪB)\b/gi, '').replace(/[„“"']/g, '').trim() || 'Nepriklausoma';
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
let cachedResult: DegaluSekimasResult | null = null;
let cachedAt = 0;
const CACHE_TTL_MS = 30 * 60 * 1000;

/**
 * Fetches ~754 Lithuanian fuel stations with daily updated prices (95, diesel, lpg)
 * from degalusekimas.lt/api/stations.
 */
export async function fetchDegaluSekimasStations(): Promise<DegaluSekimasResult> {
  const now = Date.now();
  if (cachedResult && now - cachedAt < CACHE_TTL_MS) {
    return cachedResult;
  }

  const startTime = Date.now();
  const url = 'https://degalusekimas.lt/api/stations';
  const nowIso = new Date().toISOString();

  const sourceStatus: SourceStatus = {
    id: 'degalusekimas-lt',
    name: 'DegalųSekimas.lt API',
    description: 'Kasdien atnaujinamos Lietuvos degalinių kainos (95, dyzelinas, LPG) ir kainų pokyčiai',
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

    const items = await res.json();
    if (!Array.isArray(items)) {
      sourceStatus.status = 'degraded';
      sourceStatus.errorMessage = 'Netinkamas API atsako formatas';
      return { stations: [], prices: [], status: sourceStatus };
    }

    const stations: Station[] = [];
    const prices: RawFuelPrice[] = [];
    const maxAgeMs = 14 * 24 * 60 * 60 * 1000;

    for (const item of items) {
      if (item.countryCode && item.countryCode !== 'LT') continue;
      const lat = typeof item.lat === 'number' ? item.lat : parseFloat(item.lat);
      const lng = typeof item.lng === 'number' ? item.lng : parseFloat(item.lng);
      if (isNaN(lat) || isNaN(lng) || lat < 53.5 || lat > 56.6 || lng < 20.5 || lng > 27.0) continue;

      const brand = inferBrandFromCompany(item.company);
      const address = item.address || item.municipality || 'Lietuva';
      const city = cleanCity(item.municipality);
      const stationId = `ds-${item.id || `${lat.toFixed(4)}-${lng.toFixed(4)}`}`;
      const updatedAt = toIsoDate(item.priceDate, nowIso);
      const isFresh = (now - new Date(updatedAt).getTime()) <= maxAgeMs;

      const p95 = item.price95 != null ? Number(item.price95) : undefined;
      const pdiesel = item.priceDiesel != null ? Number(item.priceDiesel) : undefined;
      const plpg = item.priceLpg != null ? Number(item.priceLpg) : undefined;

      const stationPrices: Station['prices'] = {};

      const addFuel = (
        fuelType: 'gasoline_95' | 'diesel' | 'lpg',
        val: number | undefined,
        min: number,
        max: number
      ) => {
        if (val == null || isNaN(val) || val < min || val > max) return;
        stationPrices[fuelType] = {
          price: val,
          currency: 'EUR',
          source: 'DegalųSekimas.lt',
          updatedAt,
          alternativePrices: []
        };
        if (isFresh) {
          prices.push({
            stationId,
            brand,
            name: `${brand} ${address}`,
            address,
            lat,
            lng,
            fuelType,
            pricePerLiter: val,
            currency: 'EUR',
            sourceName: 'DegalųSekimas.lt',
            sourceUpdatedAt: updatedAt,
            fetchedAt: nowIso
          });
        }
      };

      addFuel('gasoline_95', p95, 1.35, 2.80);
      addFuel('diesel', pdiesel, 1.30, 2.80);
      addFuel('lpg', plpg, 0.50, 1.45);

      const previousPrices: Station['previousPrices'] = {};
      if (item.previousPrice95 != null && Number(item.previousPrice95) >= 1.35) {
        previousPrices.gasoline_95 = Number(item.previousPrice95);
      }
      if (item.previousPriceDiesel != null && Number(item.previousPriceDiesel) >= 1.30) {
        previousPrices.diesel = Number(item.previousPriceDiesel);
      }
      if (item.previousPriceLpg != null && Number(item.previousPriceLpg) >= 0.50) {
        previousPrices.lpg = Number(item.previousPriceLpg);
      }

      stations.push({
        id: stationId,
        slug: `${brand.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${stationId.slice(0, 12)}`,
        name: `${brand} ${address}`,
        brand,
        brandColor: BRAND_COLORS[brand] || '#64748B',
        address,
        city,
        county: city,
        lat,
        lng,
        prices: stationPrices,
        amenities: [],
        primarySource: 'DegalųSekimas.lt',
        sourcesReported: ['DegalųSekimas.lt'],
        lastUpdated: updatedAt,
        isStale: !isFresh,
        googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${brand} ${address}`)}`,
        wazeUrl: `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`,
        appleMapsUrl: `https://maps.apple.com/?q=${encodeURIComponent(`${brand} ${address}`)}&ll=${lat},${lng}`,
        previousPrices: Object.keys(previousPrices).length > 0 ? previousPrices : undefined
      });
    }

    sourceStatus.stationsCount = stations.length;
    sourceStatus.lastSuccess = nowIso;

    const result: DegaluSekimasResult = { stations, prices, status: sourceStatus };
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
