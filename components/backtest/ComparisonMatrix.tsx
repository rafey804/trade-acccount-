'use client';

import React, { useState, useMemo } from 'react';
import { ArrowUpDown, ShieldCheck, ShieldAlert } from 'lucide-react';
import { useBacktest } from './BacktestProvider';
import type { StrategyResult } from '@/lib/backtest-types';

type SortKey =
  | 'rank'
  | 'strategy_name'
  | 'total_trades'
  | 'win_rate'
  | 'profit_factor'
  | 'net_profit'
  | 'max_drawdown_pct'
  | 'max_consecutive_losses'
  | 'avg_rr'
  | 'expectancy_r';

export default function ComparisonMatrix() {
  const { results, selectedStrategy, setSelectedStrategy } = useBacktest();
  const [sortKey, setSortKey] = useState<SortKey>('rank');
  const [sortAsc, setSortAsc] = useState<boolean>(true);

  const sorted = useMemo(() => {
    if (!results?.strategy_results) return [];
    const copy = [...results.strategy_results];
    copy.sort((a, b) => {
      const va = a[sortKey];
      const vb = b[sortKey];
      if (typeof va === 'string' && typeof vb === 'string') {
        return sortAsc ? va.localeCompare(vb) : vb.localeCompare(va);
      }
      return sortAsc ? Number(va) - Number(vb) : Number(vb) - Number(va);
    });
    return copy;
  }, [results, sortKey, sortAsc]);

  if (!results || !sorted.length) return null;

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(key === 'rank' || key === 'max_drawdown_pct' || key === 'max_consecutive_losses');
    }
  };

  const columns: { key: SortKey; label: string }[] = [
    { key: 'rank', label: 'Rank' },
    { key: 'strategy_name', label: 'Strategy' },
    { key: 'total_trades', label: 'Trades' },
    { key: 'win_rate', label: 'Win Rate' },
    { key: 'profit_factor', label: 'PF' },
    { key: 'net_profit', label: 'Net Profit' },
    { key: 'max_drawdown_pct', label: 'Max DD' },
    { key: 'max_consecutive_losses', label: 'Max Streak' },
    { key: 'avg_rr', label: 'Avg R:R' },
    { key: 'expectancy_r', label: 'Expectancy' },
  ];

  return (
    <div className="cyber-card !p-0 overflow-hidden mb-5">
      <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: '1px solid var(--border)' }}>
        <div>
          <h3 className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
            Strategy Comparison Matrix
          </h3>
          <p className="text-[11px]" style={{ color: 'var(--fg-3)' }}>
            Click any column to sort • Click a row to inspect trades below
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr style={{ background: 'var(--surface-2)' }}>
              {columns.map((col) => (
                <th
                  key={col.key}
                  onClick={() => toggleSort(col.key)}
                  className="cursor-pointer select-none whitespace-nowrap"
                >
                  <span className="inline-flex items-center gap-1">
                    {col.label}
                    <ArrowUpDown size={11} style={{ opacity: sortKey === col.key ? 1 : 0.35 }} />
                  </span>
                </th>
              ))}
              <th className="whitespace-nowrap">IS vs OOS WR</th>
              <th className="whitespace-nowrap">Prop-Firm</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((s: StrategyResult) => {
              const isSelected = selectedStrategy === s.strategy_name;
              return (
                <tr
                  key={s.strategy_name}
                  onClick={() => setSelectedStrategy(s.strategy_name)}
                  className="cursor-pointer"
                  style={{
                    background: isSelected ? 'var(--cyber-cyan-dim)' : 'transparent',
                  }}
                >
                  <td className="font-mono font-bold" style={{ color: s.rank === 1 ? 'var(--gold)' : 'var(--fg-2)' }}>
                    #{s.rank}
                  </td>
                  <td className="font-semibold whitespace-nowrap" style={{ color: 'var(--fg)' }}>
                    {s.strategy_name.replace(/_/g, ' ')}
                  </td>
                  <td className="font-mono">{s.total_trades}</td>
                  <td
                    className="font-mono font-semibold"
                    style={{ color: s.win_rate >= 50 ? 'var(--profit)' : 'var(--fg-2)' }}
                  >
                    {s.win_rate}%
                  </td>
                  <td
                    className="font-mono font-bold"
                    style={{ color: s.profit_factor >= 1.5 ? 'var(--profit)' : s.profit_factor >= 1 ? 'var(--gold)' : 'var(--loss)' }}
                  >
                    {s.profit_factor}
                  </td>
                  <td
                    className="font-mono font-bold whitespace-nowrap"
                    style={{ color: s.net_profit >= 0 ? 'var(--profit)' : 'var(--loss)' }}
                  >
                    {s.net_profit >= 0 ? '+' : ''}${s.net_profit.toLocaleString()} ({s.net_return_pct >= 0 ? '+' : ''}
                    {s.net_return_pct}%)
                  </td>
                  <td
                    className="font-mono"
                    style={{ color: s.prop_firm_passed ? 'var(--fg)' : 'var(--loss)' }}
                  >
                    {s.max_drawdown_pct}%
                  </td>
                  <td className="font-mono">{s.max_consecutive_losses}</td>
                  <td className="font-mono">{s.avg_rr}R</td>
                  <td
                    className="font-mono font-semibold"
                    style={{ color: s.expectancy_r >= 0 ? 'var(--profit)' : 'var(--loss)' }}
                  >
                    {s.expectancy_r >= 0 ? '+' : ''}
                    {s.expectancy_r}R
                  </td>
                  <td className="font-mono text-xs whitespace-nowrap" style={{ color: 'var(--fg-2)' }}>
                    {s.in_sample_win_rate}% / {s.out_of_sample_win_rate}%
                  </td>
                  <td>
                    <span
                      className="badge"
                      style={{
                        background: s.prop_firm_passed ? 'var(--profit-dim)' : 'var(--loss-dim)',
                        color: s.prop_firm_passed ? 'var(--profit)' : 'var(--loss)',
                      }}
                    >
                      {s.prop_firm_passed ? (
                        <span className="flex items-center gap-1">
                          <ShieldCheck size={11} /> PASS
                        </span>
                      ) : (
                        <span className="flex items-center gap-1">
                          <ShieldAlert size={11} /> BREACH
                        </span>
                      )}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

