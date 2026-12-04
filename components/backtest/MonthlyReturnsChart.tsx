'use client';

import React from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell } from 'recharts';
import { useBacktest } from './BacktestProvider';

export default function MonthlyReturnsChart() {
  const { results } = useBacktest();
  const data = results?.monthly_returns || [];

  if (!results || !data.length) return null;

  return (
    <div className="cyber-card">
      <div className="mb-4">
        <h3 className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
          Monthly Returns Consistency
        </h3>
        <p className="text-[11px]" style={{ color: 'var(--fg-3)' }}>
          Month-by-month net PnL across all executed trades
        </p>
      </div>

      <div className="h-[260px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="month" stroke="var(--fg-3)" tick={{ fontSize: 11 }} />
            <YAxis stroke="var(--fg-3)" tick={{ fontSize: 11 }} tickFormatter={(v) => `$${v}`} />
            <Tooltip
              contentStyle={{
                background: 'var(--surface)',
                border: '1px solid var(--border-strong)',
                borderRadius: '12px',
                fontSize: '12px',
              }}
              formatter={(value: unknown, name: unknown) => [
                name === 'pnl' ? `$${Number(value).toLocaleString()}` : String(value),
                name === 'pnl' ? 'Net PnL' : String(name),
              ]}
            />
            <Bar dataKey="pnl" name="pnl" radius={[6, 6, 0, 0]}>
              {data.map((entry, idx) => (
                <Cell key={idx} fill={entry.pnl >= 0 ? '#22C55E' : '#EF4444'} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

