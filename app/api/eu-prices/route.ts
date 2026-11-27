import { NextResponse } from 'next/server';

export interface EuCountryPrice {
  code: string;
  nameLt: string;
  flag: string;
  gasoline95: number | null;
  diesel: number | null;
  lpg: number | null;
  change95: number | null;
  changeDiesel: number | null;
  isEu: boolean;
  isNeighbour?: boolean;
}

const COUNTRY_META: Record<string, { nameLt: string; flag: string; isEu: boolean; isNeighbour?: boolean }> = {
  LT: { nameLt: 'Lietuva', flag: '🇱🇹', isEu: true },
  PL: { nameLt: 'Lenkija', flag: '🇵🇱', isEu: true, isNeighbour: true },
  LV: { nameLt: 'Latvija', flag: '🇱🇻', isEu: true, isNeighbour: true },
  EE: { nameLt: 'Estija', flag: '🇪🇪', isEu: true, isNeighbour: true },
  DE: { nameLt: 'Vokietija', flag: '🇩🇪', isEu: true },
  FR: { nameLt: 'Prancūzija', flag: '🇫🇷', isEu: true },
  ES: { nameLt: 'Ispanija', flag: '🇪🇸', isEu: true },
  IT: { nameLt: 'Italija', flag: '🇮🇹', isEu: true },
  NL: { nameLt: 'Nyderlandai', flag: '🇳🇱', isEu: true },
  BE: { nameLt: 'Belgija', flag: '🇧🇪', isEu: true },
  AT: { nameLt: 'Austrija', flag: '🇦🇹', isEu: true },
  CZ: { nameLt: 'Čekija', flag: '🇨🇿', isEu: true },
  SK: { nameLt: 'Slovakija', flag: '🇸🇰', isEu: true },
  HU: { nameLt: 'Vengrija', flag: '🇭🇺', isEu: true },
  RO: { nameLt: 'Rumunija', flag: '🇷🇴', isEu: true },
  BG: { nameLt: 'Bulgarija', flag: '🇧🇬', isEu: true },
  SE: { nameLt: 'Švedija', flag: '🇸🇪', isEu: true },
  FI: { nameLt: 'Suomija', flag: '🇫🇮', isEu: true },
  DK: { nameLt: 'Danija', flag: '🇩🇰', isEu: true },
  PT: { nameLt: 'Portugalija', flag: '🇵🇹', isEu: true },
  GR: { nameLt: 'Graikija', flag: '🇬🇷', isEu: true },
  IE: { nameLt: 'Airija', flag: '🇮🇪', isEu: true },
  HR: { nameLt: 'Kroatija', flag: '🇭🇷', isEu: true },
  SI: { nameLt: 'Slovėnija', flag: '🇸🇮', isEu: true },
  LU: { nameLt: 'Liuksemburgas', flag: '🇱🇺', isEu: true },
  CY: { nameLt: 'Kipras', flag: '🇨🇾', isEu: true },
  MT: { nameLt: 'Malta', flag: '🇲🇹', isEu: true },
  NO: { nameLt: 'Norvegija', flag: '🇳🇴', isEu: false },
  CH: { nameLt: 'Šveicarija', flag: '🇨🇭', isEu: false },
  GB: { nameLt: 'Jungtinė Karalystė', flag: '🇬🇧', isEu: false },
};

const FALLBACK_FX: Record<string, number> = {
  EUR: 1,
  PLN: 4.30,
  CZK: 25.3,
  HUF: 405,
  RON: 4.97,
  BGN: 1.9558,
  SEK: 11.4,
  DKK: 7.46,
  NOK: 11.7,
  CHF: 0.94,
  GBP: 0.835,
};

export async function GET() {
  try {
    const [pricesRes, fxRes] = await Promise.all([
      fetch('https://openvan.camp/api/fuel/prices', {
        headers: { Accept: 'application/json' },
        next: { revalidate: 3600 },
      }),
      fetch('https://api.frankfurter.app/latest?from=EUR', {
        headers: { Accept: 'application/json' },
        next: { revalidate: 86400 },
      }).catch(() => null),
    ]);

    let rates: Record<string, number> = { ...FALLBACK_FX };
    if (fxRes && fxRes.ok) {
      try {
        const fxJson = await fxRes.json();
        if (fxJson?.rates) {
          rates = { ...FALLBACK_FX, ...fxJson.rates, EUR: 1 };
        }
      } catch {
        // ignore, use fallback FX
      }
    }

    if (!pricesRes.ok) {
      throw new Error(`OpenVan HTTP ${pricesRes.status}`);
    }

    const json = await pricesRes.json();
    const rawData = json?.data || {};
    const countries: EuCountryPrice[] = [];

    for (const [code, meta] of Object.entries(COUNTRY_META)) {
      const entry = rawData[code];
      if (!entry || !entry.prices) continue;

      const cur = entry.currency || 'EUR';
      const rate = rates[cur] || 1;
      const toEur = (val: any): number | null => {
        if (val === null || val === undefined || Number.isNaN(Number(val))) return null;
        return +(Number(val) / rate).toFixed(3);
      };

      const g95 = toEur(entry.prices.gasoline);
      const diesel = toEur(entry.prices.diesel);
      const lpg = toEur(entry.prices.lpg);

      if (!g95 && !diesel) continue;

      countries.push({
        code,
        nameLt: meta.nameLt,
        flag: meta.flag,
        gasoline95: g95,
        diesel,
        lpg,
        change95: toEur(entry.price_changes?.gasoline),
        changeDiesel: toEur(entry.price_changes?.diesel),
        isEu: meta.isEu,
        isNeighbour: meta.isNeighbour,
      });
    }

    const euOnly = countries.filter((c) => c.isEu);
    const avg95List = euOnly.map((c) => c.gasoline95).filter((v): v is number => v !== null);
    const avgDList = euOnly.map((c) => c.diesel).filter((v): v is number => v !== null);
    const avgLpgList = euOnly.map((c) => c.lpg).filter((v): v is number => v !== null);

    const euAvg = {
      gasoline95: avg95List.length ? +(avg95List.reduce((a, b) => a + b, 0) / avg95List.length).toFixed(3) : 1.75,
      diesel: avgDList.length ? +(avgDList.reduce((a, b) => a + b, 0) / avgDList.length).toFixed(3) : 1.85,
      lpg: avgLpgList.length ? +(avgLpgList.reduce((a, b) => a + b, 0) / avgLpgList.length).toFixed(3) : 0.85,
    };

    return NextResponse.json({
      countries,
      euAvg,
      updatedAt: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('[API /api/eu-prices] Error:', error);
    return NextResponse.json(
      { countries: [], euAvg: { gasoline95: 1.75, diesel: 1.85, lpg: 0.85 }, error: error.message },
      { status: 200 }
    );
  }
}

