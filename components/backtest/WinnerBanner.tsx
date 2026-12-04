'use client';

import React from 'react';
import { Trophy, ShieldCheck, ShieldAlert, TrendingUp, Activity } from 'lucide-react';
import { useBacktest } from './BacktestProvider';

export default function WinnerBanner() {
  const { results } = useBacktest();
  if (!results || !results.strategy_results?.length) return null;

  const winner = results.strategy_results[0];
  const passed = winner.prop_firm_passed;

  return (
    <div className="cyber-card-glow mb-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
            style={{ background: 'var(--gold-dim)', border: '1px solid var(--gold-border)' }}
          >
            <Trophy size={24} style={{ color: 'var(--gold)' }} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="badge" style={{ background: 'var(--gold-dim)', color: 'var(--gold)' }}>
                #1 Recommended Strategy
              </span>
              <span
                className="badge"
                style={{
                  background: passed ? 'var(--profit-dim)' : 'var(--loss-dim)',
                  color: passed ? 'var(--profit)' : 'var(--loss)',
                }}
              >
                {passed ? (
                  <span className="flex items-center gap-1">
                    <ShieldCheck size={12} /> PROP-FIRM PASS
                  </span>
                ) : (
                  <span className="flex items-center gap-1">
                    <ShieldAlert size={12} /> PROP-FIRM BREACH
                  </span>
                )}
              </span>
              <span className="text-xs font-mono" style={{ color: 'var(--fg-3)' }}>
                Score: {winner.prop_firm_score}/100
              </span>
            </div>
            <h2 className="text-lg font-black tracking-tight" style={{ color: 'var(--fg)' }}>
              {winner.strategy_name.replace(/_/g, ' ')}
            </h2>
            <ul className="mt-1.5 space-y-0.5">
              {results.best_strategy.reasons.map((r, idx) => (
                <li key={idx} className="text-xs flex items-center gap-1.5" style={{ color: 'var(--fg-2)' }}>
                  <TrendingUp size={12} style={{ color: 'var(--cyber-cyan)' }} />
                  {r}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Key KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
          <div className="px-3.5 py-2.5 rounded-xl" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
            <div className="label">Net Profit</div>
            <div
              className="text-base font-black font-mono mt-0.5"
              style={{ color: winner.net_profit >= 0 ? 'var(--profit)' : 'var(--loss)' }}
            >
              {winner.net_profit >= 0 ? '+' : ''}${winner.net_profit.toLocaleString()}
            </div>
            <div className="text-[11px] font-mono" style={{ color: 'var(--fg-3)' }}>
              {winner.net_return_pct >= 0 ? '+' : ''}
              {winner.net_return_pct}%
            </div>
          </div>

          <div className="px-3.5 py-2.5 rounded-xl" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
            <div className="label">Profit Factor</div>
            <div className="text-base font-black font-mono mt-0.5" style={{ color: 'var(--cyber-cyan)' }}>
              {winner.profit_factor}
            </div>
            <div className="text-[11px] font-mono" style={{ color: 'var(--fg-3)' }}>
              Exp: {winner.expectancy_r}R
            </div>
          </div>

          <div className="px-3.5 py-2.5 rounded-xl" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
            <div className="label">Max Drawdown</div>
            <div
              className="text-base font-black font-mono mt-0.5"
              style={{ color: passed ? 'var(--profit)' : 'var(--loss)' }}
            >
              {winner.max_drawdown_pct}%
            </div>
            <div className="text-[11px] font-mono" style={{ color: 'var(--fg-3)' }}>
              ${winner.max_drawdown_usd.toLocaleString()}
            </div>
          </div>

          <div className="px-3.5 py-2.5 rounded-xl" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
            <div className="label">IS vs OOS WR</div>
            <div className="text-base font-black font-mono mt-0.5 flex items-center gap-1" style={{ color: 'var(--fg)' }}>
              <Activity size={13} style={{ color: 'var(--gold)' }} />
              {winner.in_sample_win_rate}% / {winner.out_of_sample_win_rate}%
            </div>
            <div className="text-[11px] font-mono" style={{ color: 'var(--fg-3)' }}>
              {winner.total_trades} trades
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

