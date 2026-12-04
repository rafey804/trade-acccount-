'use client';

import React, { useMemo } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell } from 'recharts';
import { useBacktest } from './BacktestProvider';

export default function SessionBreakdownChart() {
  const { results } = useBacktest();

  const data = useMemo(() => {
    if (!results) return [];
    const sess = (results.session_breakdown || []).map((s) => ({
      name: s.session,
      win_rate: s.win_rate,
      net_pnl: s.net_pnl,
      trades: s.trades,
    }));
    const regimes = (results.asian_regime_breakdown || []).map((r) => ({
      name: `Asian: ${r.regime}`,
      win_rate: r.win_rate,
      net_pnl: r.net_pnl,
      trades: r.trades,
    }));
    return [...sess, ...regimes];
  }, [results]);

  if (!results || !data.length) return null;

  return (
    <div className="cyber-card">
      <div className="mb-4">
        <h3 className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
          Session & Asian Regime Breakdown
        </h3>
        <p className="text-[11px]" style={{ color: 'var(--fg-3)' }}>
          Win Rate % & Net PnL across London, New York, and Asian Tight Range vs One-Way Trend days
        </p>
      </div>

      <div className="h-[260px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="name" stroke="var(--fg-3)" tick={{ fontSize: 10 }} />
            <YAxis yAxisId="left" stroke="var(--fg-3)" tick={{ fontSize: 11 }} tickFormatter={(v) => `${v}%`} />
            <YAxis
              yAxisId="right"
              orientation="right"
              stroke="var(--fg-3)"
              tick={{ fontSize: 11 }}
              tickFormatter={(v) => `$${v}`}
            />
            <Tooltip
              contentStyle={{
                background: 'var(--surface)',
                border: '1px solid var(--border-strong)',
                borderRadius: '12px',
                fontSize: '12px',
              }}
            />
            <Bar yAxisId="left" dataKey="win_rate" name="Win Rate %" fill="#06D6E0" radius={[6, 6, 0, 0]} />
            <Bar yAxisId="right" dataKey="net_pnl" name="Net PnL ($)" radius={[6, 6, 0, 0]}>
              {data.map((entry, idx) => (
                <Cell key={idx} fill={entry.net_pnl >= 0 ? '#22C55E' : '#EF4444'} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

