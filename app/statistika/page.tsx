'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { NationalTrendChart } from '@/components/NationalTrendChart';
import { AggregatedResponse, FuelType, Station, TrendPoint } from '@/lib/types';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  ReferenceLine,
  CartesianGrid,
} from 'recharts';
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  Fuel,
  MapPin,
  Trophy,
  AlertTriangle,
  Loader2,
  Building2,
  Zap,
  Globe,
  Search,
  ArrowUpDown,
  Sparkles,
  PiggyBank,
  Gauge,
} from 'lucide-react';

interface BrandStats {
  brand: string;
  brandColor: string;
  stationCount: number;
  pricedCount: number;
  avg95: number | null;
  avgDiesel: number | null;
  avgLpg: number | null;
  avg98: number | null;
  cheapest95: number | null;
  cheapestDiesel: number | null;
  cheapestLpg: number | null;
  isEvNetwork: boolean;
  avgKw: number | null;
}

interface CityStats {
  city: string;
  stationCount: number;
  avg95: number | null;
  avgDiesel: number | null;
  avgLpg: number | null;
}

interface EuCountryPrice {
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

interface EuPricesResponse {
  countries: EuCountryPrice[];
  euAvg: {
    gasoline95: number;
    diesel: number;
    lpg: number;
  };
}

const FUEL_OPTIONS: Array<{ id: FuelType; label: string; short: string; tankLiters: number; color: string }> = [
  { id: 'gasoline_95', label: '95 Benzinas', short: '95', tankLiters: 50, color: '#10b981' },
  { id: 'diesel', label: 'Dyzelinas', short: 'Dyzelinas', tankLiters: 50, color: '#3b82f6' },
  { id: 'lpg', label: 'LPG Dujos', short: 'LPG', tankLiters: 40, color: '#f59e0b' },
  { id: 'gasoline_98', label: '98 Benzinas', short: '98', tankLiters: 50, color: '#8b5cf6' },
];

export default function StatistikaPage() {
  const [data, setData] = useState<AggregatedResponse | null>(null);
  const [trends, setTrends] = useState<TrendPoint[]>([]);
  const [euData, setEuData] = useState<EuPricesResponse | null>(null);
  const [marketPulse, setMarketPulse] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [selectedFuel, setSelectedFuel] = useState<FuelType>('gasoline_95');
  const [unitMode, setUnitMode] = useState<'liter' | 'tank'>('liter');
  const [currency, setCurrency] = useState<'EUR' | 'PLN' | 'USD'>('EUR');
  const [networkTab, setNetworkTab] = useState<'fuel' | 'ev'>('fuel');
  const [citySearch, setCitySearch] = useState('');
  const [citySort, setCitySort] = useState<'count' | 'cheapest' | 'expensive'>('count');
  const [euFilter, setEuFilter] = useState<'all' | 'neighbours'>('all');
  const [euSort, setEuSort] = useState<'rank' | 'name'>('rank');

  useEffect(() => {
    Promise.all([
      fetch('/api/prices').then((r) => r.json()),
      fetch('/api/national-trends').then((r) => r.json()).catch(() => ({ trends: [] })),
      fetch('/api/eu-prices').then((r) => r.json()).catch(() => null),
      fetch('/api/market-pulse').then((r) => r.json()).catch(() => null),
    ]).then(([priceData, trendData, euRes, pulseRes]) => {
      setData(priceData);
      setTrends(Array.isArray(trendData) ? trendData : trendData?.trends || []);
      if (euRes && Array.isArray(euRes.countries)) {
        setEuData(euRes);
      }
      if (pulseRes?.sources) {
        setMarketPulse(pulseRes.sources);
      }
      setLoading(false);
    });
  }, []);

  const currentFuelMeta = FUEL_OPTIONS.find((f) => f.id === selectedFuel) || FUEL_OPTIONS[0];
  const FX_RATES: Record<'EUR' | 'PLN' | 'USD', { rate: number; symbol: string }> = {
    EUR: { rate: 1, symbol: '€' },
    PLN: { rate: 4.28, symbol: 'zł' },
    USD: { rate: 1.09, symbol: '$' },
  };
  const fx = FX_RATES[currency];
  const tankMultiplier = unitMode === 'tank' ? currentFuelMeta.tankLiters : 1;
  const decimals = unitMode === 'tank' ? 2 : 3;
  const unitLabel = unitMode === 'tank' ? fx.symbol : `${fx.symbol}/L`;

  const formatVal = (pricePerLiter: number | null | undefined, customTankLiters?: number) => {
    if (pricePerLiter === null || pricePerLiter === undefined) return '—';
    const mult = unitMode === 'tank' ? customTankLiters ?? currentFuelMeta.tankLiters : 1;
    return `${(pricePerLiter * mult * fx.rate).toFixed(decimals)} ${unitLabel}`;
  };

  // Separate fuel vs EV stations
  const { fuelStations, evStations } = useMemo(() => {
    const all = data?.stations || [];
    const fuel: Station[] = [];
    const ev: Station[] = [];
    for (const s of all) {
      if (s.isEvOnly) ev.push(s);
      else fuel.push(s);
    }
    return { fuelStations: fuel, evStations: ev };
  }, [data]);

  // National stats for selected fuel
  const fuelSummary = useMemo(() => {
    const priced = fuelStations
      .map((s) => ({ station: s, price: s.prices[selectedFuel]?.price }))
      .filter((x): x is { station: Station; price: number } => typeof x.price === 'number' && x.price > 0)
      .sort((a, b) => a.price - b.price);

    if (priced.length === 0) {
      return {
        count: 0,
        min: null as number | null,
        max: null as number | null,
        avg: data?.nationalAverages?.[selectedFuel]?.price ?? null,
        cheapestStation: null as Station | null,
        expensiveStation: null as Station | null,
        maxTankSavings: 0,
      };
    }

    const avg = +(priced.reduce((sum, x) => sum + x.price, 0) / priced.length).toFixed(3);
    const min = priced[0].price;
    const max = priced[priced.length - 1].price;

    return {
      count: priced.length,
      min,
      max,
      avg,
      cheapestStation: priced[0].station,
      expensiveStation: priced[priced.length - 1].station,
      maxTankSavings: +((max - min) * currentFuelMeta.tankLiters).toFixed(2),
    };
  }, [fuelStations, selectedFuel, data, currentFuelMeta.tankLiters]);

  // Brand stats
  const { fuelBrandStats, evBrandStats } = useMemo(() => {
    if (!data?.stations) return { fuelBrandStats: [] as BrandStats[], evBrandStats: [] as BrandStats[] };

    const map = new Map<string, { stations: Station[]; color: string }>();
    for (const s of data.stations) {
      const existing = map.get(s.brand);
      if (existing) existing.stations.push(s);
      else map.set(s.brand, { stations: [s], color: s.brandColor || '#10b981' });
    }

    const allBrands: BrandStats[] = Array.from(map.entries()).map(([brand, { stations, color }]) => {
      const p95 = stations.map((s) => s.prices.gasoline_95?.price).filter((v): v is number => typeof v === 'number');
      const pD = stations.map((s) => s.prices.diesel?.price).filter((v): v is number => typeof v === 'number');
      const pL = stations.map((s) => s.prices.lpg?.price).filter((v): v is number => typeof v === 'number');
      const p98 = stations.map((s) => s.prices.gasoline_98?.price).filter((v): v is number => typeof v === 'number');
      const kwList = stations.map((s) => s.evPowerKw).filter((v): v is number => typeof v === 'number' && v > 0);
      const evOnlyCount = stations.filter((s) => s.isEvOnly).length;
      const hasAnyFuelPrice = p95.length > 0 || pD.length > 0 || pL.length > 0 || p98.length > 0;

      return {
        brand,
        brandColor: color,
        stationCount: stations.length,
        pricedCount: new Set([
          ...stations.filter((s) => s.prices.gasoline_95 || s.prices.diesel || s.prices.lpg || s.prices.gasoline_98).map((s) => s.id),
        ]).size,
        avg95: p95.length ? +(p95.reduce((a, b) => a + b, 0) / p95.length).toFixed(3) : null,
        avgDiesel: pD.length ? +(pD.reduce((a, b) => a + b, 0) / pD.length).toFixed(3) : null,
        avgLpg: pL.length ? +(pL.reduce((a, b) => a + b, 0) / pL.length).toFixed(3) : null,
        avg98: p98.length ? +(p98.reduce((a, b) => a + b, 0) / p98.length).toFixed(3) : null,
        cheapest95: p95.length ? Math.min(...p95) : null,
        cheapestDiesel: pD.length ? Math.min(...pD) : null,
        cheapestLpg: pL.length ? Math.min(...pL) : null,
        isEvNetwork: !hasAnyFuelPrice && evOnlyCount > 0,
        avgKw: kwList.length ? Math.round(kwList.reduce((a, b) => a + b, 0) / kwList.length) : null,
      };
    });

    return {
      fuelBrandStats: allBrands
        .filter((b) => !b.isEvNetwork && b.pricedCount > 0)
        .sort((a, b) => b.stationCount - a.stationCount),
      evBrandStats: allBrands
        .filter((b) => b.isEvNetwork)
        .sort((a, b) => b.stationCount - a.stationCount),
    };
  }, [data]);

  // Brand BarChart data for selected fuel
  const brandChartData = useMemo(() => {
    const getVal = (b: BrandStats) =>
      selectedFuel === 'gasoline_95'
        ? b.avg95
        : selectedFuel === 'diesel'
        ? b.avgDiesel
        : selectedFuel === 'lpg'
        ? b.avgLpg
        : b.avg98;

    return fuelBrandStats
      .map((b) => {
        const val = getVal(b);
        return val !== null
          ? {
              brand: b.brand,
              price: +(val * tankMultiplier).toFixed(decimals),
              rawPrice: val,
              color: b.brandColor,
              count: b.stationCount,
            }
          : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => a.rawPrice - b.rawPrice)
      .slice(0, 14);
  }, [fuelBrandStats, selectedFuel, tankMultiplier, decimals]);

  const cheapestBrand = brandChartData[0] || null;

  // Price Distribution Histogram
  const histogramData = useMemo(() => {
    const prices = fuelStations
      .map((s) => s.prices[selectedFuel]?.price)
      .filter((v): v is number => typeof v === 'number' && v > 0);
    if (prices.length < 5) return [];

    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const bucketCount = 8;
    const step = Math.max((max - min) / bucketCount, 0.01);

    const buckets = Array.from({ length: bucketCount }, (_, i) => {
      const low = min + i * step;
      const high = low + step;
      return {
        label: `${(low * tankMultiplier).toFixed(unitMode === 'tank' ? 0 : 2)}–${(high * tankMultiplier).toFixed(unitMode === 'tank' ? 0 : 2)}`,
        low,
        high,
        count: 0,
        isCheapestZone: i <= 1,
        isExpensiveZone: i >= bucketCount - 2,
      };
    });

    for (const p of prices) {
      const idx = Math.min(Math.floor((p - min) / step), bucketCount - 1);
      if (buckets[idx]) buckets[idx].count += 1;
    }

    return buckets;
  }, [fuelStations, selectedFuel, tankMultiplier, unitMode]);

  // City stats (only fuel stations with prices)
  const cityStats = useMemo<CityStats[]>(() => {
    if (!fuelStations.length) return [];
    const map = new Map<string, Station[]>();
    for (const s of fuelStations) {
      const city = s.city || 'Kita';
      const existing = map.get(city);
      if (existing) existing.push(s);
      else map.set(city, [s]);
    }

    const list = Array.from(map.entries())
      .map(([city, stations]) => {
        const p95 = stations.map((s) => s.prices.gasoline_95?.price).filter((v): v is number => typeof v === 'number');
        const pD = stations.map((s) => s.prices.diesel?.price).filter((v): v is number => typeof v === 'number');
        const pL = stations.map((s) => s.prices.lpg?.price).filter((v): v is number => typeof v === 'number');
        return {
          city,
          stationCount: stations.length,
          avg95: p95.length ? +(p95.reduce((a, b) => a + b, 0) / p95.length).toFixed(3) : null,
          avgDiesel: pD.length ? +(pD.reduce((a, b) => a + b, 0) / pD.length).toFixed(3) : null,
          avgLpg: pL.length ? +(pL.reduce((a, b) => a + b, 0) / pL.length).toFixed(3) : null,
        };
      })
      .filter((c) => c.stationCount >= 2 && (c.avg95 !== null || c.avgDiesel !== null));

    const q = citySearch.trim().toLowerCase();
    const filtered = q ? list.filter((c) => c.city.toLowerCase().includes(q)) : list;

    return filtered.sort((a, b) => {
      if (citySort === 'count') return b.stationCount - a.stationCount;
      const aVal = (selectedFuel === 'diesel' ? a.avgDiesel : selectedFuel === 'lpg' ? a.avgLpg : a.avg95) ?? 99;
      const bVal = (selectedFuel === 'diesel' ? b.avgDiesel : selectedFuel === 'lpg' ? b.avgLpg : b.avg95) ?? 99;
      return citySort === 'cheapest' ? aVal - bVal : bVal - aVal;
    });
  }, [fuelStations, citySearch, citySort, selectedFuel]);

  // Top 5 cheapest & most expensive
  const sortedByFuel = useMemo(() => {
    const withPrice = fuelStations
      .filter((s) => s.prices[selectedFuel]?.price)
      .sort((a, b) => a.prices[selectedFuel]!.price - b.prices[selectedFuel]!.price);
    return {
      cheapest: withPrice.slice(0, 5),
      expensive: withPrice.slice(-5).reverse(),
    };
  }, [fuelStations, selectedFuel]);

  // EU ranking & Lithuania insights (fuel-prices.eu style)
  const euInsights = useMemo(() => {
    if (!euData?.countries?.length) return null;
    const fuelKey: 'gasoline95' | 'diesel' | 'lpg' =
      selectedFuel === 'diesel' ? 'diesel' : selectedFuel === 'lpg' ? 'lpg' : 'gasoline95';
    const euAvgVal =
      fuelKey === 'diesel'
        ? euData.euAvg.diesel
        : fuelKey === 'lpg'
        ? euData.euAvg.lpg
        : euData.euAvg.gasoline95;

    const ranked = [...euData.countries]
      .filter((c) => c[fuelKey] !== null)
      .sort((a, b) => (a[fuelKey] as number) - (b[fuelKey] as number));

    const ltIndex = ranked.findIndex((c) => c.code === 'LT');
    const ltCountry = ltIndex >= 0 ? ranked[ltIndex] : null;
    const neighbours = ranked.filter((c) => c.isNeighbour);
    const cheapestNeighbour = neighbours[0] || null;

    return {
      ranked,
      fuelKey,
      euAvgVal,
      ltRank: ltIndex >= 0 ? ltIndex + 1 : null,
      totalRanked: ranked.length,
      ltPrice: ltCountry ? (ltCountry[fuelKey] as number) : null,
      cheapestCountry: ranked[0] || null,
      expensiveCountry: ranked[ranked.length - 1] || null,
      cheapestNeighbour,
    };
  }, [euData, selectedFuel]);

  if (loading) {
    return (
      <>
        <Navbar />
        <main className="flex-1 flex items-center justify-center min-h-[65vh]">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="w-9 h-9 animate-spin text-emerald-500" />
            <span className="text-sm font-semibold text-slate-500">Kraunama rinkos ir Europos statistika...</span>
          </div>
        </main>
        <Footer />
      </>
    );
  }

  return (
    <>
      <Navbar
        sourcesOnlineCount={data?.sourcesOnlineCount}
        totalSourcesCount={data?.totalSourcesCount}
        sourceStatuses={data?.sourceStatuses}
        nationalAverages={data?.nationalAverages}
        lastUpdated={data?.timestamp}
      />

      <main className="flex-1 pb-16">
        {/* Hero + Interactive Controls */}
        <section className="bg-gradient-to-br from-slate-50 via-emerald-50/30 to-teal-50/20 dark:from-slate-950 dark:via-emerald-950/15 dark:to-slate-950 border-b border-slate-200 dark:border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-11">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="flex items-center gap-3.5">
                <div className="flex items-center justify-center w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-500/20 shrink-0">
                  <BarChart3 className="w-6 h-6" />
                </div>
                <div>
                  <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
                    Degalų Rinkos Analitika ir Statistika
                  </h1>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                    Tinklų palyginimas, kainų pasiskirstymas, Europos reitingai ir bako sutaupymo potencialas
                  </p>
                </div>
              </div>

              {/* Global Fuel & Unit Controls */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1 rounded-xl shadow-sm">
                  {FUEL_OPTIONS.map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setSelectedFuel(f.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        selectedFuel === f.id
                          ? 'bg-emerald-500 text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {f.short}
                    </button>
                  ))}
                </div>

                {/* €/L vs 50L Tank Toggle (fuel-prices.eu style) */}
                <div className="flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1 rounded-xl shadow-sm">
                  <button
                    onClick={() => setUnitMode('liter')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      unitMode === 'liter'
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    € / litras
                  </button>
                  <button
                    onClick={() => setUnitMode('tank')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      unitMode === 'tank'
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Pilnas {currentFuelMeta.tankLiters} L bakas
                  </button>
                </div>

                {/* Multi-Currency Switcher (EUR / PLN / USD) */}
                <div className="flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1 rounded-xl shadow-sm">
                  {(['EUR', 'PLN', 'USD'] as const).map((cur) => (
                    <button
                      key={cur}
                      onClick={() => setCurrency(cur)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        currency === cur
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {cur}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Live Market Pulse Strip (/api/market-pulse) */}
            {marketPulse && (marketPulse.degalusekimas || marketPulse.pigiausiaskuras || marketPulse.degalukainosChains) && (
              <div className="mt-6 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span>Dienos Rinkos Pulsas</span>
                    {marketPulse.degalusekimas?.priceDate && (
                      <span className="text-[11px] font-normal text-slate-400">
                        ({marketPulse.degalusekimas.priceDate})
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400">
                    Šaltiniai: DegalųSekimas.lt · PigiausiasKuras.lt · DegalųKainos.lt
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  {[
                    {
                      label: '95 Benzinas',
                      cur: marketPulse.degalusekimas?.fuel95?.avg ?? marketPulse.pigiausiaskuras?.b95?.avg,
                      prev: marketPulse.degalusekimas?.previous?.fuel95?.avg,
                      min: marketPulse.degalusekimas?.fuel95?.min ?? marketPulse.pigiausiaskuras?.b95?.min,
                      color: 'text-emerald-500',
                    },
                    {
                      label: 'Dyzelinas',
                      cur: marketPulse.degalusekimas?.diesel?.avg ?? marketPulse.pigiausiaskuras?.diesel?.avg,
                      prev: marketPulse.degalusekimas?.previous?.diesel?.avg,
                      min: marketPulse.degalusekimas?.diesel?.min ?? marketPulse.pigiausiaskuras?.diesel?.min,
                      color: 'text-blue-400',
                    },
                    {
                      label: 'LPG Dujos',
                      cur: marketPulse.degalusekimas?.lpg?.avg ?? marketPulse.pigiausiaskuras?.lpg?.avg,
                      prev: marketPulse.degalusekimas?.previous?.lpg?.avg,
                      min: marketPulse.degalusekimas?.lpg?.min ?? marketPulse.pigiausiaskuras?.lpg?.min,
                      color: 'text-amber-400',
                    },
                    {
                      label: '98 Benzinas',
                      cur: marketPulse.pigiausiaskuras?.b98?.avg,
                      prev: null,
                      min: marketPulse.pigiausiaskuras?.b98?.min,
                      color: 'text-purple-400',
                    },
                  ].map((item) => {
                    const delta = item.cur && item.prev ? item.cur - item.prev : null;
                    return (
                      <div
                        key={item.label}
                        className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 px-3 py-2.5"
                      >
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          {item.label}
                        </div>
                        <div className="flex items-baseline gap-1.5 mt-0.5">
                          <span className={`text-base font-black font-mono ${item.color}`}>
                            {item.cur ? `${(item.cur * fx.rate).toFixed(3)} ${fx.symbol}` : '—'}
                          </span>
                          {delta !== null && Math.abs(delta) >= 0.001 && (
                            <span
                              className={`text-[10px] font-bold font-mono ${
                                delta < 0 ? 'text-emerald-500' : 'text-rose-400'
                              }`}
                            >
                              {delta < 0 ? `↓${delta.toFixed(3)}` : `↑+${delta.toFixed(3)}`}
                            </span>
                          )}
                        </div>
                        {item.min && (
                          <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
                            nuo {(item.min * fx.rate).toFixed(3)} {fx.symbol}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {Array.isArray(marketPulse.degalukainosChains) && marketPulse.degalukainosChains.length > 0 && (
                  <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pt-1">
                    {marketPulse.degalukainosChains.slice(0, 8).map((c: any) => (
                      <div
                        key={c.id || c.slug}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 text-[11px] shrink-0"
                      >
                        {c.logo_url && (
                          <img
                            src={c.logo_url}
                            alt={c.name}
                            className="w-4 h-4 object-contain rounded-sm bg-white/90 p-0.5"
                          />
                        )}
                        <span className="font-semibold text-slate-700 dark:text-slate-200">{c.name}</span>
                        <span className="text-slate-400 font-mono">{c.stations_count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 4 Rich KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-7">
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4.5 shadow-sm">
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <span>Stebimos stotys</span>
                  <Fuel className="w-4 h-4 text-emerald-500" />
                </div>
                <div className="text-2xl font-black text-slate-900 dark:text-white mt-1.5">
                  {fuelStations.length}{' '}
                  <span className="text-xs font-bold text-slate-400">+ {evStations.length} EV</span>
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  <strong className="text-emerald-600 dark:text-emerald-400">{fuelSummary.count}</strong> degalinių su{' '}
                  {currentFuelMeta.short} kaina
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4.5 shadow-sm">
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <span>Lietuvos vidurkis ({currentFuelMeta.short})</span>
                  <Gauge className="w-4 h-4 text-blue-500" />
                </div>
                <div className="text-2xl font-black text-slate-900 dark:text-white mt-1.5 font-mono">
                  {formatVal(fuelSummary.avg)}
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  {unitMode === 'tank' ? `${currentFuelMeta.tankLiters} litrų užpylimas` : 'Visų fiksuotų stočių vidurkis'}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-200/70 dark:border-emerald-900/50 p-4.5 shadow-sm">
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  <span>Sutaupymo potencialas</span>
                  <PiggyBank className="w-4 h-4 text-emerald-500" />
                </div>
                <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1.5 font-mono">
                  {fuelSummary.maxTankSavings.toFixed(2)} €
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  Skirtumas per {currentFuelMeta.tankLiters} L baką ({fuelSummary.min?.toFixed(3) ?? '—'} –{' '}
                  {fuelSummary.max?.toFixed(3) ?? '—'} €)
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4.5 shadow-sm">
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <span>Pigiausias tinklas</span>
                  <Trophy className="w-4 h-4 text-amber-500" />
                </div>
                <div className="text-2xl font-black text-slate-900 dark:text-white mt-1.5 truncate">
                  {cheapestBrand ? cheapestBrand.brand : '—'}
                </div>
                <div className="text-xs text-slate-500 mt-1 font-mono">
                  {cheapestBrand
                    ? `Vid. ${cheapestBrand.price.toFixed(decimals)} ${unitLabel} (${cheapestBrand.count} st.)`
                    : 'Nėra duomenų'}
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-8">
          {/* Interactive Charts Row: Brand Bar Chart + Price Distribution Histogram */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Brand Average Price Bar Chart */}
            <section className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <Building2 className="w-5 h-5 text-emerald-500" />
                    Tinklų kainų palyginimas ({currentFuelMeta.label})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Žalia – pigiau už šalies vidurkį, raudona – brangiau
                  </p>
                </div>
                {fuelSummary.avg && (
                  <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono self-start">
                    Vidurkis: {formatVal(fuelSummary.avg)}
                  </span>
                )}
              </div>

              <div className="h-80 w-full">
                {brandChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={brandChartData}
                      layout="vertical"
                      margin={{ top: 5, right: 24, left: 10, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.12} horizontal={false} />
                      <XAxis
                        type="number"
                        domain={['dataMin - 0.03', 'dataMax + 0.02']}
                        tick={{ fontSize: 11, fill: '#94a3b8' }}
                        tickFormatter={(v) => `${Number(v).toFixed(unitMode === 'tank' ? 0 : 2)} €`}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="brand"
                        width={110}
                        tick={{ fontSize: 11, fill: '#cbd5e1', fontWeight: 600 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          borderRadius: '12px',
                          border: '1px solid rgba(148, 163, 184, 0.2)',
                          color: '#fff',
                          fontSize: '12px',
                        }}
                        formatter={(val: any) => [`${Number(val).toFixed(decimals)} ${unitLabel}`, 'Vid. kaina']}
                      />
                      {fuelSummary.avg && (
                        <ReferenceLine
                          x={+(fuelSummary.avg * tankMultiplier).toFixed(decimals)}
                          stroke="#94a3b8"
                          strokeDasharray="4 4"
                        />
                      )}
                      <Bar dataKey="price" radius={[0, 8, 8, 0]} barSize={18}>
                        {brandChartData.map((entry) => {
                          const isCheaper = fuelSummary.avg ? entry.rawPrice <= fuelSummary.avg : true;
                          return (
                            <Cell
                              key={entry.brand}
                              fill={isCheaper ? '#10b981' : '#f43f5e'}
                              fillOpacity={0.85}
                            />
                          );
                        })}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-sm text-slate-400">
                    Šiam kurui nėra pakankamai tinklų duomenų
                  </div>
                )}
              </div>
            </section>

            {/* Price Distribution Histogram */}
            <section className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm">
              <div className="mb-4">
                <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-blue-500" />
                  Kainų pasiskirstymas rinkoje
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Kiek degalinių patenka į kiekvieną kainų rėžį ({currentFuelMeta.short})
                </p>
              </div>

              <div className="h-80 w-full">
                {histogramData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={histogramData} margin={{ top: 10, right: 10, left: -18, bottom: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.12} vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 10, fill: '#94a3b8' }}
                        angle={-25}
                        textAnchor="end"
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          borderRadius: '12px',
                          border: '1px solid rgba(148, 163, 184, 0.2)',
                          color: '#fff',
                          fontSize: '12px',
                        }}
                        formatter={(val: any) => [`${val} degalinių`, 'Kiekis']}
                        labelFormatter={(l) => `Intervalas: ${l} ${unitLabel}`}
                      />
                      <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                        {histogramData.map((b, i) => (
                          <Cell
                            key={i}
                            fill={b.isCheapestZone ? '#10b981' : b.isExpensiveZone ? '#f43f5e' : '#3b82f6'}
                            fillOpacity={0.85}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-sm text-slate-400">
                    Nepakanka duomenų pasiskirstymui
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* National Trends Chart */}
          <NationalTrendChart trends={trends} nationalAverages={data?.nationalAverages || {}} />

          {/* European Comparison Section (fuel-prices.eu style) */}
          {euInsights && (
            <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <Globe className="w-5 h-5 text-emerald-500" />
                    Lietuva Europos kontekste (fuel-prices.eu modelis)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Palyginimas su kitomis Europos šalimis ir kaimynėmis ({currentFuelMeta.label})
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-semibold">
                    <button
                      onClick={() => setEuFilter('all')}
                      className={`px-3 py-1.5 rounded-lg transition-colors ${
                        euFilter === 'all'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold shadow-sm'
                          : 'text-slate-500'
                      }`}
                    >
                      Visos šalys ({euInsights.ranked.length})
                    </button>
                    <button
                      onClick={() => setEuFilter('neighbours')}
                      className={`px-3 py-1.5 rounded-lg transition-colors ${
                        euFilter === 'neighbours'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold shadow-sm'
                          : 'text-slate-500'
                      }`}
                    >
                      Baltijos šalys ir kaimynai
                    </button>
                  </div>

                  <button
                    onClick={() => setEuSort(euSort === 'rank' ? 'name' : 'rank')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                  >
                    <ArrowUpDown className="w-3.5 h-3.5" />
                    {euSort === 'rank' ? 'Pagal pigumą' : 'Pagal pavadinimą'}
                  </button>
                </div>
              </div>

              {/* Lithuania & Extremes Highlights */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-5 sm:p-6 bg-slate-50/70 dark:bg-slate-950/40 border-b border-slate-200 dark:border-slate-800">
                <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-500/30 shadow-sm">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-500">
                    🇱🇹 Mano šalis: Lietuva
                  </div>
                  <div className="flex items-baseline justify-between mt-1.5">
                    <span className="text-2xl font-black text-slate-900 dark:text-white font-mono">
                      {formatVal(euInsights.ltPrice)}
                    </span>
                    {euInsights.ltRank && (
                      <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                        #{euInsights.ltRank} iš {euInsights.totalRanked} Europoje
                      </span>
                    )}
                  </div>
                  {euInsights.ltPrice !== null && (
                    <p className="text-xs text-slate-500 mt-1.5">
                      {euInsights.ltPrice <= euInsights.euAvgVal ? (
                        <span className="text-emerald-500 font-semibold">
                          {(((euInsights.euAvgVal - euInsights.ltPrice) / euInsights.euAvgVal) * 100).toFixed(1)}%
                          pigiau už ES vidurkį
                        </span>
                      ) : (
                        <span className="text-rose-500 font-semibold">
                          {(((euInsights.ltPrice - euInsights.euAvgVal) / euInsights.euAvgVal) * 100).toFixed(1)}%
                          brangiau už ES vidurkį
                        </span>
                      )}
                    </p>
                  )}
                </div>

                {euInsights.cheapestNeighbour && (
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Pigiausias kaimynas
                    </div>
                    <div className="flex items-baseline justify-between mt-1.5">
                      <span className="text-lg font-black text-slate-900 dark:text-white">
                        {euInsights.cheapestNeighbour.flag} {euInsights.cheapestNeighbour.nameLt}
                      </span>
                      <span className="text-lg font-black text-emerald-500 font-mono">
                        {formatVal(euInsights.cheapestNeighbour[euInsights.fuelKey])}
                      </span>
                    </div>
                    {euInsights.ltPrice !== null && euInsights.cheapestNeighbour[euInsights.fuelKey] !== null && (
                      <p className="text-xs text-slate-500 mt-1.5">
                        Skirtumas 50 L bakui:{' '}
                        <strong className="text-slate-800 dark:text-slate-200">
                          {(
                            ((euInsights.cheapestNeighbour[euInsights.fuelKey] as number) - euInsights.ltPrice) *
                            currentFuelMeta.tankLiters
                          ).toFixed(2)}{' '}
                          €
                        </strong>
                      </p>
                    )}
                  </div>
                )}

                {euInsights.cheapestCountry && euInsights.expensiveCountry && (
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400 font-semibold">Pigiausia ES/Europoje:</span>
                      <span className="font-bold text-emerald-500 font-mono">
                        {euInsights.cheapestCountry.flag} {euInsights.cheapestCountry.nameLt}{' '}
                        {formatVal(euInsights.cheapestCountry[euInsights.fuelKey])}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400 font-semibold">Brangiausia:</span>
                      <span className="font-bold text-rose-500 font-mono">
                        {euInsights.expensiveCountry.flag} {euInsights.expensiveCountry.nameLt}{' '}
                        {formatVal(euInsights.expensiveCountry[euInsights.fuelKey])}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100 dark:border-slate-800">
                      <span className="text-slate-400 font-semibold">ES vidurkis:</span>
                      <span className="font-bold text-slate-700 dark:text-slate-300 font-mono">
                        {formatVal(euInsights.euAvgVal)}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Countries Grid */}
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-800/50 text-left">
                    <tr>
                      <th className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-500">#</th>
                      <th className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-500">Šalis</th>
                      <th className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-500 text-right">
                        95 Benzinas
                      </th>
                      <th className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-500 text-right">
                        Dyzelinas
                      </th>
                      <th className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-500 text-right">
                        LPG
                      </th>
                      <th className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-500 text-right">
                        vs ES vid.
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {euInsights.ranked
                      .filter((c) => euFilter === 'all' || c.code === 'LT' || c.isNeighbour)
                      .sort((a, b) =>
                        euSort === 'name'
                          ? a.nameLt.localeCompare(b.nameLt, 'lt')
                          : (a[euInsights.fuelKey] as number) - (b[euInsights.fuelKey] as number)
                      )
                      .map((c) => {
                        const rank = euInsights.ranked.findIndex((r) => r.code === c.code) + 1;
                        const activeVal = c[euInsights.fuelKey] as number;
                        const diffPct = ((activeVal - euInsights.euAvgVal) / euInsights.euAvgVal) * 100;
                        const isLt = c.code === 'LT';

                        return (
                          <tr
                            key={c.code}
                            className={`transition-colors ${
                              isLt
                                ? 'bg-emerald-500/10 hover:bg-emerald-500/15'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/30'
                            }`}
                          >
                            <td className="px-4 py-2.5 text-xs font-bold text-slate-400">{rank}</td>
                            <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">
                              <span className="mr-2">{c.flag}</span>
                              {c.nameLt}
                              {isLt && (
                                <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-emerald-500 text-white font-bold">
                                  LT
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                              {formatVal(c.gasoline95, 50)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                              {formatVal(c.diesel, 50)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono text-slate-500 dark:text-slate-400">
                              {formatVal(c.lpg, 40)}
                            </td>
                            <td
                              className={`px-4 py-2.5 text-right font-mono text-xs font-bold ${
                                diffPct <= 0 ? 'text-emerald-500' : 'text-rose-500'
                              }`}
                            >
                              {diffPct > 0 ? '+' : ''}
                              {diffPct.toFixed(1)}%
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Brand Comparison Table (Cleanly separated Fuel vs EV!) */}
          <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-emerald-500" />
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Tinklų suvestinė ({networkTab === 'fuel' ? fuelBrandStats.length : evBrandStats.length})
                </h2>
              </div>

              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-semibold self-start">
                <button
                  onClick={() => setNetworkTab('fuel')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
                    networkTab === 'fuel'
                      ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 font-bold shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  <Fuel className="w-3.5 h-3.5" />
                  Degalinių tinklai
                </button>
                <button
                  onClick={() => setNetworkTab('ev')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
                    networkTab === 'ev'
                      ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 font-bold shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  EV krovimo tinklai ({evBrandStats.length})
                </button>
              </div>
            </div>

            {networkTab === 'fuel' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-800/50 text-left">
                    <tr>
                      <th className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-500">Tinklas</th>
                      <th className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-500 text-center">
                        Stočių
                      </th>
                      <th className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-500 text-right">
                        Vid. 95
                      </th>
                      <th className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-500 text-right">
                        Pig. 95
                      </th>
                      <th className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-500 text-right">
                        Vid. Dyzelinas
                      </th>
                      <th className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-500 text-right">
                        Vid. LPG
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {fuelBrandStats.map((b) => (
                      <tr key={b.brand} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <span
                              className="w-3 h-3 rounded-full shrink-0"
                              style={{ backgroundColor: b.brandColor }}
                            ></span>
                            <span className="font-semibold text-slate-900 dark:text-white">{b.brand}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-center text-slate-500 font-medium">{b.stationCount}</td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-slate-900 dark:text-white">
                          {formatVal(b.avg95, 50)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                          {formatVal(b.cheapest95, 50)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-slate-900 dark:text-white">
                          {formatVal(b.avgDiesel, 50)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-slate-600 dark:text-slate-400">
                          {formatVal(b.avgLpg, 40)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-5">
                {evBrandStats.map((b) => (
                  <div
                    key={b.brand}
                    className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Zap className="w-4 h-4 text-blue-500 shrink-0" />
                      <div className="truncate">
                        <div className="font-bold text-sm text-slate-900 dark:text-white truncate">{b.brand}</div>
                        <div className="text-[11px] text-slate-500">
                          {b.avgKw ? `Vid. galia ~${b.avgKw} kW` : 'Elektromobilių krovimas'}
                        </div>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 font-bold text-xs shrink-0">
                      {b.stationCount} st.
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Top 5 cheapest & most expensive */}
          <section>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Top 5 pigiausios & brangiausios degalinės ({currentFuelMeta.label})
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Cheapest */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-200 dark:border-emerald-900/50 shadow-sm overflow-hidden">
                <div className="px-4 py-3 bg-emerald-50 dark:bg-emerald-950/30 border-b border-emerald-200 dark:border-emerald-900/50 flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-emerald-500" />
                  <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                    5 pigiausios ({currentFuelMeta.label})
                  </span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sortedByFuel.cheapest.map((s, idx) => {
                    const price = s.prices[selectedFuel]!.price;
                    const diff = fuelSummary.avg ? price - fuelSummary.avg : 0;
                    return (
                      <div key={s.id} className="flex items-center justify-between px-4 py-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-lg font-black text-emerald-500 w-6 shrink-0">{idx + 1}</span>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">{s.name}</div>
                            <div className="text-[11px] text-slate-500">{s.city}</div>
                          </div>
                        </div>
                        <div className="text-right shrink-0 ml-2">
                          <div className="text-base font-black text-emerald-600 dark:text-emerald-400 font-mono">
                            {formatVal(price)}
                          </div>
                          {fuelSummary.avg && (
                            <div className="text-[10px] font-bold text-emerald-500 font-mono">
                              {(diff * tankMultiplier).toFixed(decimals)} € vs vid.
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {sortedByFuel.cheapest.length === 0 && (
                    <div className="px-4 py-6 text-center text-sm text-slate-400">Nėra duomenų</div>
                  )}
                </div>
              </div>

              {/* Most expensive */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-rose-200 dark:border-rose-900/50 shadow-sm overflow-hidden">
                <div className="px-4 py-3 bg-rose-50 dark:bg-rose-950/30 border-b border-rose-200 dark:border-rose-900/50 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-500" />
                  <span className="text-sm font-bold text-rose-700 dark:text-rose-400">
                    5 brangiausios ({currentFuelMeta.label})
                  </span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sortedByFuel.expensive.map((s, idx) => {
                    const price = s.prices[selectedFuel]!.price;
                    const diff = fuelSummary.avg ? price - fuelSummary.avg : 0;
                    return (
                      <div key={s.id} className="flex items-center justify-between px-4 py-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-lg font-black text-rose-500 w-6 shrink-0">{idx + 1}</span>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">{s.name}</div>
                            <div className="text-[11px] text-slate-500">{s.city}</div>
                          </div>
                        </div>
                        <div className="text-right shrink-0 ml-2">
                          <div className="text-base font-black text-rose-600 dark:text-rose-400 font-mono">
                            {formatVal(price)}
                          </div>
                          {fuelSummary.avg && (
                            <div className="text-[10px] font-bold text-rose-500 font-mono">
                              +{(diff * tankMultiplier).toFixed(decimals)} € vs vid.
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {sortedByFuel.expensive.length === 0 && (
                    <div className="px-4 py-6 text-center text-sm text-slate-400">Nėra duomenų</div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* City comparison with Visual Progress Bars */}
          <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <MapPin className="w-5 h-5 text-emerald-500" />
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Kainos pagal miestą / savivaldybę
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={citySearch}
                    onChange={(e) => setCitySearch(e.target.value)}
                    placeholder="Ieškoti miesto..."
                    className="pl-8 pr-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>

                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-semibold">
                  {(
                    [
                      { id: 'count', label: 'Pagal kiekį' },
                      { id: 'cheapest', label: 'Pigiausi' },
                      { id: 'expensive', label: 'Brangiausi' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => setCitySort(opt.id)}
                      className={`px-2.5 py-1 rounded-lg transition-colors ${
                        citySort === opt.id
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold shadow-sm'
                          : 'text-slate-500'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {cityStats.slice(0, 20).map((c) => {
                const activePrice =
                  selectedFuel === 'diesel' ? c.avgDiesel : selectedFuel === 'lpg' ? c.avgLpg : c.avg95;
                const min = fuelSummary.min ?? 1.5;
                const max = fuelSummary.max ?? 2.2;
                const ratio =
                  activePrice && max > min ? Math.min(100, Math.max(10, ((activePrice - min) / (max - min)) * 100)) : 50;
                const isCheap = fuelSummary.avg && activePrice ? activePrice <= fuelSummary.avg : true;

                return (
                  <div
                    key={c.city}
                    className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <div className="flex items-center justify-between sm:w-56 shrink-0">
                      <span className="font-bold text-sm text-slate-900 dark:text-white">{c.city}</span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 font-semibold">
                        {c.stationCount} st.
                      </span>
                    </div>

                    {/* Visual Price Bar */}
                    <div className="flex-1 flex items-center gap-3">
                      <div className="flex-1 h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            isCheap ? 'bg-emerald-500' : 'bg-rose-500'
                          }`}
                          style={{ width: `${ratio}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-5 text-xs font-mono shrink-0">
                      <div>
                        <span className="text-slate-400 mr-1.5">95:</span>
                        <strong className="text-slate-900 dark:text-white">{formatVal(c.avg95, 50)}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400 mr-1.5">D:</span>
                        <strong className="text-slate-900 dark:text-white">{formatVal(c.avgDiesel, 50)}</strong>
                      </div>
                    </div>
                  </div>
                );
              })}
              {cityStats.length === 0 && (
                <div className="px-5 py-8 text-center text-sm text-slate-400">Miestų pagal paiešką nerasta</div>
              )}
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
