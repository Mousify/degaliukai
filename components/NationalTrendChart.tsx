'use client';

import React, { useState, useMemo } from 'react';
import { TrendPoint, NationalAverage } from '@/lib/types';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine
} from 'recharts';
import { TrendingUp, TrendingDown, Minus, Info, ArrowUpRight, ArrowDownRight } from 'lucide-react';

interface NationalTrendChartProps {
  trends: TrendPoint[];
  nationalAverages: Record<string, NationalAverage>;
}

const FUEL_META = {
  '95': {
    key: 'gasoline_95' as const,
    label: '95 Benzinas',
    color: '#10b981',
    tankLiters: 50,
  },
  diesel: {
    key: 'diesel' as const,
    label: 'Dyzelinas',
    color: '#3b82f6',
    tankLiters: 50,
  },
  lpg: {
    key: 'lpg' as const,
    label: 'LPG Dujos',
    color: '#f59e0b',
    tankLiters: 40,
  },
};

export function NationalTrendChart({ trends, nationalAverages }: NationalTrendChartProps) {
  const [timeRange, setTimeRange] = useState<'1m' | '3m' | '6m' | 'all'>('3m');
  const [activeFuel, setActiveFuel] = useState<'95' | 'diesel' | 'lpg' | 'all'>('95');
  const [unitMode, setUnitMode] = useState<'liter' | 'tank'>('liter');

  const filteredTrends = useMemo(() => {
    if (!Array.isArray(trends) || trends.length === 0) return [];
    let sliced: TrendPoint[];
    switch (timeRange) {
      case '1m':
        sliced = trends.slice(-4);
        break;
      case '3m':
        sliced = trends.slice(-12);
        break;
      case '6m':
        sliced = trends.slice(-24);
        break;
      case 'all':
      default:
        sliced = trends;
        break;
    }

    if (unitMode === 'liter') return sliced;

    return sliced.map((p) => ({
      ...p,
      gasoline_95: +(p.gasoline_95 * 50).toFixed(2),
      diesel: +(p.diesel * 50).toFixed(2),
      lpg: +(p.lpg * 40).toFixed(2),
    }));
  }, [trends, timeRange, unitMode]);

  const stats = useMemo(() => {
    if (activeFuel === 'all' || filteredTrends.length === 0) return null;
    const meta = FUEL_META[activeFuel];
    const values = filteredTrends.map((p) => p[meta.key]).filter((v) => typeof v === 'number' && !Number.isNaN(v));
    if (values.length === 0) return null;

    const first = values[0];
    const last = values[values.length - 1];
    const min = Math.min(...values);
    const max = Math.max(...values);
    const avg = values.reduce((a, b) => a + b, 0) / values.length;
    const diff = last - first;
    const pct = first > 0 ? (diff / first) * 100 : 0;

    return {
      first,
      last,
      min,
      max,
      avg,
      diff,
      pct,
      color: meta.color,
      label: meta.label,
      tankLiters: meta.tankLiters,
    };
  }, [filteredTrends, activeFuel]);

  const yDomain = useMemo<[number | 'auto', number | 'auto']>(() => {
    if (activeFuel === 'all' || !stats) return ['auto', 'auto'];
    const spread = Math.max(stats.max - stats.min, unitMode === 'tank' ? 1.0 : 0.02);
    const pad = spread * 0.25;
    return [
      +(stats.min - pad).toFixed(unitMode === 'tank' ? 1 : 3),
      +(stats.max + pad).toFixed(unitMode === 'tank' ? 1 : 3),
    ];
  }, [activeFuel, stats, unitMode]);

  const decimals = unitMode === 'tank' ? 2 : 3;
  const unitSuffix = unitMode === 'tank' ? '€' : '€/L';

  return (
    <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
      {/* Header + Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white leading-tight">
                Nacionalinė Degalų Kainų Dinamika
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Europos Komisijos savaitiniai duomenys (Weekly Oil Bulletin)
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Fuel selector */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-semibold">
            {(
              [
                { id: '95', label: '95', activeClass: 'text-emerald-600 dark:text-emerald-400' },
                { id: 'diesel', label: 'Dyzelinas', activeClass: 'text-blue-600 dark:text-blue-400' },
                { id: 'lpg', label: 'LPG', activeClass: 'text-amber-600 dark:text-amber-400' },
                { id: 'all', label: 'Visi', activeClass: 'text-slate-900 dark:text-white' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                onClick={() => setActiveFuel(f.id)}
                className={`px-2.5 py-1.5 rounded-lg transition-all ${
                  activeFuel === f.id
                    ? `bg-white dark:bg-slate-900 font-bold shadow-sm ${f.activeClass}`
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Unit toggle */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-semibold">
            <button
              onClick={() => setUnitMode('liter')}
              className={`px-2.5 py-1.5 rounded-lg transition-all ${
                unitMode === 'liter'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              €/L
            </button>
            <button
              onClick={() => setUnitMode('tank')}
              className={`px-2.5 py-1.5 rounded-lg transition-all ${
                unitMode === 'tank'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              50 L bakas
            </button>
          </div>

          {/* Time Range Selector */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-semibold">
            {(
              [
                { id: '1m', label: '1 Mėn.' },
                { id: '3m', label: '3 Mėn.' },
                { id: '6m', label: '6 Mėn.' },
                { id: 'all', label: 'Visi' },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                onClick={() => setTimeRange(r.id)}
                className={`px-2.5 py-1.5 rounded-lg transition-all ${
                  timeRange === r.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold shadow-sm'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPI Summary Strip for selected fuel */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Dabar ({unitMode === 'tank' ? `${stats.tankLiters} L` : '1 L'})
            </div>
            <div className="text-lg font-black text-slate-900 dark:text-white font-mono mt-0.5">
              {stats.last.toFixed(decimals)} {unitSuffix}
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Periodo pokytis</div>
            <div
              className={`text-lg font-black font-mono mt-0.5 flex items-center gap-1 ${
                stats.diff < -0.001
                  ? 'text-emerald-500'
                  : stats.diff > 0.001
                  ? 'text-rose-500'
                  : 'text-slate-400'
              }`}
            >
              {stats.diff < -0.001 ? (
                <ArrowDownRight className="w-4 h-4 shrink-0" />
              ) : stats.diff > 0.001 ? (
                <ArrowUpRight className="w-4 h-4 shrink-0" />
              ) : (
                <Minus className="w-4 h-4 shrink-0" />
              )}
              <span>
                {stats.diff > 0 ? '+' : ''}
                {stats.diff.toFixed(decimals)} €
              </span>
              <span className="text-xs font-bold opacity-80">
                ({stats.pct > 0 ? '+' : ''}
                {stats.pct.toFixed(1)}%)
              </span>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Žemiausia</div>
            <div className="text-lg font-black text-emerald-600 dark:text-emerald-400 font-mono mt-0.5">
              {stats.min.toFixed(decimals)} {unitSuffix}
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Aukščiausia</div>
            <div className="text-lg font-black text-rose-500 font-mono mt-0.5">
              {stats.max.toFixed(decimals)} {unitSuffix}
            </div>
          </div>
        </div>
      )}

      {/* Recharts Area Chart */}
      <div className="h-72 w-full pt-1">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={filteredTrends} margin={{ top: 10, right: 12, left: -8, bottom: 0 }}>
            <defs>
              <linearGradient id="grad95" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
              </linearGradient>
              <linearGradient id="gradDiesel" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
              </linearGradient>
              <linearGradient id="gradLpg" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.0} />
              </linearGradient>
            </defs>

            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.12} vertical={false} />
            <XAxis
              dataKey="date"
              tick={{ fontSize: 11, fill: '#94a3b8' }}
              tickFormatter={(val) => String(val).slice(5)}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              domain={yDomain}
              tick={{ fontSize: 11, fill: '#94a3b8' }}
              tickFormatter={(val) => `${Number(val).toFixed(unitMode === 'tank' ? 0 : 2)} €`}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#0f172a',
                borderRadius: '14px',
                border: '1px solid rgba(148, 163, 184, 0.2)',
                color: '#fff',
                fontSize: '12px',
                boxShadow: '0 10px 25px rgba(0,0,0,0.4)',
              }}
              formatter={(val: any, name: any) => [
                `${Number(val).toFixed(decimals)} ${unitSuffix}`,
                name === 'gasoline_95' ? 'Benzinas 95' : name === 'diesel' ? 'Dyzelinas' : 'LPG Dujos',
              ]}
              labelFormatter={(label) => `Savaitė: ${label}`}
            />

            {stats && (
              <ReferenceLine
                y={stats.avg}
                stroke={stats.color}
                strokeDasharray="4 4"
                strokeOpacity={0.6}
                label={{
                  value: `Vid. ${stats.avg.toFixed(decimals)} €`,
                  position: 'insideTopRight',
                  fill: '#94a3b8',
                  fontSize: 10,
                }}
              />
            )}

            {(activeFuel === 'all' || activeFuel === '95') && (
              <Area
                type="monotone"
                dataKey="gasoline_95"
                stroke="#10b981"
                strokeWidth={3}
                fillOpacity={activeFuel === 'all' ? 0.12 : 1}
                fill="url(#grad95)"
                dot={{ r: 3.5, fill: '#10b981', strokeWidth: 2, stroke: '#0f172a' }}
                activeDot={{ r: 6 }}
              />
            )}
            {(activeFuel === 'all' || activeFuel === 'diesel') && (
              <Area
                type="monotone"
                dataKey="diesel"
                stroke="#3b82f6"
                strokeWidth={3}
                fillOpacity={activeFuel === 'all' ? 0.12 : 1}
                fill="url(#gradDiesel)"
                dot={{ r: 3.5, fill: '#3b82f6', strokeWidth: 2, stroke: '#0f172a' }}
                activeDot={{ r: 6 }}
              />
            )}
            {(activeFuel === 'all' || activeFuel === 'lpg') && (
              <Area
                type="monotone"
                dataKey="lpg"
                stroke="#f59e0b"
                strokeWidth={2.5}
                fillOpacity={activeFuel === 'all' ? 0.12 : 1}
                fill="url(#gradLpg)"
                dot={{ r: 3.5, fill: '#f59e0b', strokeWidth: 2, stroke: '#0f172a' }}
                activeDot={{ r: 6 }}
              />
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Bottom notice */}
      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <Info className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>
            Duomenys atspindi Europos Komisijos oficialius vidurkius su PVM ir akcizais.
            {activeFuel === 'all' && ' Pasirinkite konkretų kurą viršuje, kad matytumėte priartintą skalę.'}
          </span>
        </div>
      </div>
    </div>
  );
}
