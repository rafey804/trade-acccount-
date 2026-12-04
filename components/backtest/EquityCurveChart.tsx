'use client';

import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import { useBacktest } from './BacktestProvider';

const PALETTE = ['#06D6E0', '#E8B84B', '#22C55E', '#E040FB', '#3B82F6'];

export default function EquityCurveChart() {
  const { results } = useBacktest();
  const [hidden, setHidden] = useState<Record<string, boolean>>({});

  const strategies = results?.strategy_results || [];

  // Build aligned trade-index equity series
  const chartData = useMemo(() => {
    if (!strategies.length) return [];
    const maxLen = Math.max(...strategies.map((s) => s.equity_curve.length));
    const rows: Record<string, number | string>[] = [];
    for (let i = 0; i < maxLen; i++) {
      const row: Record<string, number | string> = { step: i };
      for (const s of strategies) {
        const pt = s.equity_curve[Math.min(i, s.equity_curve.length - 1)];
        row[s.strategy_name] = pt ? pt.equity : results?.config?.starting_balance || 100000;
      }
      rows.push(row);
    }
    return rows;
  }, [strategies, results?.config?.starting_balance]);

  if (!results || !strategies.length) return null;

  const startingBal = results.config.starting_balance || 100000;
  const maxDdLimit = startingBal * (1 - (results.config.max_drawdown_pct || 0.03));

  const toggleStrategy = (name: string) => {
    setHidden((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  return (
    <div className="cyber-card mb-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
            Multi-Strategy Equity Curve Overlay
          </h3>
          <p className="text-[11px]" style={{ color: 'var(--fg-3)' }}>
            Red dashed line marks {((results.config.max_drawdown_pct || 0.03) * 100).toFixed(1)}% Static Max Drawdown Limit ($
            {maxDdLimit.toLocaleString()})
          </p>
        </div>

        {/* Toggle pills */}
        <div className="flex flex-wrap gap-1.5">
          {strategies.map((s, idx) => {
            const color = PALETTE[idx % PALETTE.length];
            const isHidden = !!hidden[s.strategy_name];
            return (
              <button
                key={s.strategy_name}
                type="button"
                onClick={() => toggleStrategy(s.strategy_name)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition-opacity"
                style={{
                  background: 'var(--surface-2)',
                  border: `1px solid ${isHidden ? 'var(--border)' : color}`,
                  opacity: isHidden ? 0.45 : 1,
                  color: 'var(--fg)',
                }}
              >
                <span className="w-2 h-2 rounded-full" style={{ background: color }} />
                {s.strategy_name.replace(/Strategy_\d+_/, '').replace(/_/g, ' ')}
              </button>
            );
          })}
        </div>
      </div>

      <div className="h-[320px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 10, right: 16, left: 10, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="step" stroke="var(--fg-3)" tick={{ fontSize: 11 }} />
            <YAxis
              stroke="var(--fg-3)"
              tick={{ fontSize: 11 }}
              domain={['auto', 'auto']}
              tickFormatter={(v) => `$${(Number(v) / 1000).toFixed(1)}k`}
            />
            <Tooltip
              contentStyle={{
                background: 'var(--surface)',
                border: '1px solid var(--border-strong)',
                borderRadius: '12px',
                fontSize: '12px',
              }}
              formatter={(value: unknown, name: unknown) => [
                `$${Number(value).toLocaleString()}`,
                String(name).replace(/_/g, ' '),
              ]}
            />
            <ReferenceLine
              y={maxDdLimit}
              stroke="#EF4444"
              strokeDasharray="6 4"
              strokeWidth={2}
              label={{ value: 'Max DD Limit', position: 'insideBottomRight', fill: '#EF4444', fontSize: 11 }}
            />
            {strategies.map((s, idx) =>
              hidden[s.strategy_name] ? null : (
                <Line
                  key={s.strategy_name}
                  type="monotone"
                  dataKey={s.strategy_name}
                  stroke={PALETTE[idx % PALETTE.length]}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4 }}
                />
              )
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

