'use client';

import React, { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useBacktest } from './BacktestProvider';

const PAGE_SIZE = 20;

export default function TradeInspector() {
  const { results, selectedStrategy, setSelectedStrategy } = useBacktest();
  const [sessionFilter, setSessionFilter] = useState<string>('ALL');
  const [directionFilter, setDirectionFilter] = useState<string>('ALL');
  const [reasonFilter, setReasonFilter] = useState<string>('ALL');
  const [page, setPage] = useState<number>(1);

  const activeStrategy = useMemo(() => {
    if (!results?.strategy_results?.length) return null;
    return (
      results.strategy_results.find((s) => s.strategy_name === selectedStrategy) ||
      results.strategy_results[0]
    );
  }, [results, selectedStrategy]);

  const filteredTrades = useMemo(() => {
    if (!activeStrategy) return [];
    return activeStrategy.trades.filter((t) => {
      if (sessionFilter !== 'ALL' && t.session !== sessionFilter) return false;
      if (directionFilter !== 'ALL' && t.direction !== directionFilter) return false;
      if (reasonFilter !== 'ALL' && t.exit_reason !== reasonFilter) return false;
      return true;
    });
  }, [activeStrategy, sessionFilter, directionFilter, reasonFilter]);

  if (!results || !activeStrategy) return null;

  const totalPages = Math.max(1, Math.ceil(filteredTrades.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageTrades = filteredTrades.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const fmtTime = (iso: string) => {
    try {
      return iso.replace('T', ' ').slice(0, 16);
    } catch {
      return iso;
    }
  };

  return (
    <div className="cyber-card !p-0 overflow-hidden mt-5">
      <div
        className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
        style={{ borderBottom: '1px solid var(--border)' }}
      >
        <div>
          <h3 className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
            Trade-by-Trade Inspector
          </h3>
          <p className="text-[11px]" style={{ color: 'var(--fg-3)' }}>
            {filteredTrades.length} trades for {activeStrategy.strategy_name.replace(/_/g, ' ')}
          </p>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeStrategy.strategy_name}
            onChange={(e) => {
              setSelectedStrategy(e.target.value);
              setPage(1);
            }}
            className="form-input !w-auto text-xs"
          >
            {results.strategy_results.map((s) => (
              <option key={s.strategy_name} value={s.strategy_name}>
                #{s.rank} {s.strategy_name.replace(/_/g, ' ')}
              </option>
            ))}
          </select>

          <select
            value={sessionFilter}
            onChange={(e) => {
              setSessionFilter(e.target.value);
              setPage(1);
            }}
            className="form-input !w-auto text-xs"
          >
            <option value="ALL">All Sessions</option>
            <option value="London">London</option>
            <option value="New York">New York</option>
            <option value="Asian">Asian</option>
          </select>

          <select
            value={directionFilter}
            onChange={(e) => {
              setDirectionFilter(e.target.value);
              setPage(1);
            }}
            className="form-input !w-auto text-xs"
          >
            <option value="ALL">All Directions</option>
            <option value="Long">Long</option>
            <option value="Short">Short</option>
          </select>

          <select
            value={reasonFilter}
            onChange={(e) => {
              setReasonFilter(e.target.value);
              setPage(1);
            }}
            className="form-input !w-auto text-xs"
          >
            <option value="ALL">All Exits</option>
            <option value="TP">TP</option>
            <option value="SL">SL</option>
            <option value="BE">BE</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr style={{ background: 'var(--surface-2)' }}>
              <th>Entry (PKT)</th>
              <th>Exit (PKT)</th>
              <th>Dir</th>
              <th>Session</th>
              <th>Asian Regime</th>
              <th>Entry</th>
              <th>SL</th>
              <th>TP</th>
              <th>Exit</th>
              <th>R-Mult</th>
              <th>Net PnL</th>
            </tr>
          </thead>
          <tbody>
            {pageTrades.length === 0 ? (
              <tr>
                <td colSpan={11} className="text-center py-8" style={{ color: 'var(--fg-3)' }}>
                  No trades match the selected filters.
                </td>
              </tr>
            ) : (
              pageTrades.map((t, i) => (
                <tr key={`${t.entry_time}-${i}`}>
                  <td className="font-mono text-xs whitespace-nowrap">{fmtTime(t.entry_time)}</td>
                  <td className="font-mono text-xs whitespace-nowrap">{fmtTime(t.exit_time)}</td>
                  <td>
                    <span
                      className="badge"
                      style={{
                        background: t.direction === 'Long' ? 'var(--profit-dim)' : 'var(--loss-dim)',
                        color: t.direction === 'Long' ? 'var(--profit)' : 'var(--loss)',
                      }}
                    >
                      {t.direction}
                    </span>
                  </td>
                  <td className="text-xs">{t.session}</td>
                  <td className="text-xs" style={{ color: 'var(--fg-2)' }}>
                    {t.asian_regime}
                  </td>
                  <td className="font-mono text-xs">{t.entry_price.toFixed(2)}</td>
                  <td className="font-mono text-xs">{t.stop_loss.toFixed(2)}</td>
                  <td className="font-mono text-xs">{t.take_profit.toFixed(2)}</td>
                  <td>
                    <span
                      className="badge"
                      style={{
                        background:
                          t.exit_reason === 'TP'
                            ? 'var(--profit-dim)'
                            : t.exit_reason === 'BE'
                              ? 'var(--gold-dim)'
                              : 'var(--loss-dim)',
                        color:
                          t.exit_reason === 'TP'
                            ? 'var(--profit)'
                            : t.exit_reason === 'BE'
                              ? 'var(--gold)'
                              : 'var(--loss)',
                      }}
                    >
                      {t.exit_reason}
                    </span>
                  </td>
                  <td
                    className="font-mono text-xs font-bold"
                    style={{ color: t.r_multiple >= 0 ? 'var(--profit)' : 'var(--loss)' }}
                  >
                    {t.r_multiple >= 0 ? '+' : ''}
                    {t.r_multiple}R
                  </td>
                  <td
                    className="font-mono text-xs font-bold whitespace-nowrap"
                    style={{ color: t.net_pnl >= 0 ? 'var(--profit)' : 'var(--loss)' }}
                  >
                    {t.net_pnl >= 0 ? '+' : ''}${t.net_pnl.toFixed(2)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div
        className="px-5 py-3 flex items-center justify-between text-xs"
        style={{ borderTop: '1px solid var(--border)', color: 'var(--fg-2)' }}
      >
        <span>
          Page {safePage} of {totalPages}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="btn-secondary !px-2.5 !py-1.5 disabled:opacity-40"
          >
            <ChevronLeft size={14} />
          </button>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="btn-secondary !px-2.5 !py-1.5 disabled:opacity-40"
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}

