'use client';

// =============================================================================
// EquityCurve — Cyberpunk Neon Cyan Area Chart
// =============================================================================

import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { TrendingUp } from 'lucide-react';
import type { TimePeriod, EquitySnapshot } from '@/lib/types';

interface Props {
  snapshots: EquitySnapshot[];
  loading: boolean;
}

const PERIODS: { label: string; value: TimePeriod }[] = [
  { label: '30D', value: '30d' },
  { label: '60D', value: '60d' },
  { label: '90D', value: '90d' },
];

function Tip({ active, payload, label }: { active?: boolean; payload?: Array<{ value: number }>; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="cyber-tooltip">
      <p className="text-[10px] font-mono font-bold uppercase tracking-widest mb-1" style={{ color: 'var(--cyber-cyan)' }}>
        {label}
      </p>
      <p className="text-base font-black font-mono" style={{ color: 'var(--fg)' }}>
        ${Number(payload[0].value).toLocaleString('en-US', { minimumFractionDigits: 2 })}
      </p>
    </div>
  );
}

export default function EquityCurve({ snapshots, loading }: Props) {
  const [period, setPeriod] = useState<TimePeriod>('30d');
  const days = { '30d': 30, '60d': 60, '90d': 90 };

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days[period]);

  const data = snapshots
    .filter((s) => new Date(s.recordedAt) >= cutoff)
    .map((s) => ({
      date: new Date(s.recordedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      equity: s.totalEquity,
    }));

  const hasData = data.length > 0;
  const positive = hasData && data[data.length - 1].equity >= data[0].equity;
  const lineCol = positive ? '#00F0FF' : '#FF3B5C';

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.2, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="cyber-card hud-corners h-full flex flex-col justify-between"
    >
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <TrendingUp size={14} style={{ color: 'var(--cyber-cyan)' }} />
          <p className="text-[10px] font-mono font-bold uppercase tracking-widest" style={{ color: 'var(--cyber-cyan)' }}>
            EQUITY TRAJECTORY
          </p>
        </div>
        <div
          className="flex gap-1 p-1 rounded-xl"
          style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
        >
          {PERIODS.map((p) => (
            <button
              key={p.value}
              onClick={() => setPeriod(p.value)}
              className="px-3 py-1 text-[10px] font-mono font-bold rounded-lg transition-all cursor-pointer"
              style={{
                background: period === p.value ? 'var(--cyber-cyan-dim)' : 'transparent',
                color: period === p.value ? 'var(--cyber-cyan)' : 'var(--fg-3)',
                border: period === p.value ? '1px solid rgba(0, 240, 255, 0.3)' : '1px solid transparent',
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="h-[260px] sm:h-[290px]">
        {loading ? (
          <div className="w-full h-full animate-shimmer rounded-xl" />
        ) : !hasData ? (
          <div
            className="w-full h-full flex flex-col items-center justify-center gap-2 rounded-xl"
            style={{ background: 'var(--surface-2)', border: '1px dashed var(--cyber-border)' }}
          >
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center"
              style={{ background: 'var(--cyber-cyan-dim)', color: 'var(--cyber-cyan)' }}
            >
              <TrendingUp size={18} />
            </div>
            <p className="text-xs font-mono font-bold uppercase tracking-wider" style={{ color: 'var(--fg-2)' }}>
              NO EQUITY SNAPSHOTS RECORDED
            </p>
            <p className="text-[11px] font-mono text-center max-w-xs" style={{ color: 'var(--fg-3)' }}>
              Connect your Exness MT5 EA or log trades to plot your live equity trajectory.
            </p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="cyberEquityGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={lineCol} stopOpacity={0.28} />
                  <stop offset="100%" stopColor={lineCol} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--cyber-border)" vertical={false} />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 10, fill: 'var(--fg-3)', fontWeight: 600 }}
                tickLine={false}
                axisLine={false}
                dy={8}
              />
              <YAxis
                tick={{ fontSize: 10, fill: 'var(--fg-3)', fontWeight: 600 }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => `$${v.toLocaleString()}`}
                dx={-4}
              />
              <Tooltip content={<Tip />} />
              <Area
                type="monotone"
                dataKey="equity"
                stroke={lineCol}
                strokeWidth={2.5}
                fill="url(#cyberEquityGrad)"
                dot={false}
                activeDot={{ r: 5, fill: lineCol, stroke: '#05070D', strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </motion.div>
  );
}
