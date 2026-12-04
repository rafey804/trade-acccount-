'use client';

// =============================================================================
// LiveTrades — Cyberpunk HUD Live MT5 Open Positions Monitor
// =============================================================================

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { TrendingUp, TrendingDown, Wifi, WifiOff, RefreshCw, Terminal } from 'lucide-react';

type LivePosition = {
  id: string;
  ticket: number;
  symbol: string;
  direction: 'Long' | 'Short';
  volume: number;
  open_price: number;
  current_price: number;
  floating_pnl: number;
  swap: number;
  open_time: string;
  last_updated: string;
};

export default function LiveTrades() {
  const [positions, setPositions] = useState<LivePosition[]>([]);
  const [totalFloating, setTotalFloating] = useState(0);
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [isLive, setIsLive] = useState(false);

  const fetchPositions = async () => {
    try {
      const res = await fetch('/api/exness/live-positions');
      if (res.ok) {
        const data = await res.json();
        setPositions(data.positions || []);
        setTotalFloating(data.totalFloating || 0);
        setLastUpdate(new Date());
        setIsLive(true);
      }
    } catch {
      setIsLive(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPositions();
    const interval = setInterval(fetchPositions, 5000);
    return () => clearInterval(interval);
  }, []);

  const formatTime = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleTimeString('en-PK', { hour: '2-digit', minute: '2-digit' });
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-PK', { day: '2-digit', month: 'short' });
  };

  return (
    <div className="cyber-card hud-corners">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <div className="relative flex items-center justify-center w-7 h-7 rounded-lg" style={{ background: 'var(--cyber-cyan-dim)' }}>
            <Terminal size={14} style={{ color: 'var(--cyber-cyan)' }} />
            {positions.length > 0 && (
              <span
                className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full animate-ping"
                style={{ background: 'var(--profit)' }}
              />
            )}
          </div>
          <div>
            <h2 className="text-xs font-mono font-bold uppercase tracking-widest" style={{ color: 'var(--cyber-cyan)' }}>
              LIVE POSITIONS // MT5 STREAM
            </h2>
            <p className="text-[10px] font-mono mt-0.5" style={{ color: 'var(--fg-3)' }}>
              {isLive
                ? `POLLING 5S • LAST SYNC ${lastUpdate?.toLocaleTimeString('en-PK', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
                : 'MT5 EA OFFLINE'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold"
            style={{
              background: isLive ? 'var(--profit-dim)' : 'var(--surface-2)',
              color: isLive ? 'var(--profit)' : 'var(--fg-3)',
              border: '1px solid var(--border)',
            }}
          >
            {isLive ? <Wifi size={12} /> : <WifiOff size={12} />}
            {isLive ? 'ONLINE' : 'OFFLINE'}
          </span>

          <button
            onClick={fetchPositions}
            className="p-2 rounded-lg transition-colors cursor-pointer"
            style={{ background: 'var(--surface-2)', border: '1px solid var(--cyber-border)' }}
            aria-label="Refresh live positions"
          >
            <RefreshCw size={12} style={{ color: 'var(--cyber-cyan)' }} />
          </button>

          {positions.length > 0 && (
            <div
              className="px-3 py-1 rounded-lg text-xs font-black font-mono"
              style={{
                background: totalFloating >= 0 ? 'var(--profit-dim)' : 'var(--loss-dim)',
                color: totalFloating >= 0 ? 'var(--profit)' : 'var(--loss)',
                border: `1px solid ${totalFloating >= 0 ? 'var(--profit)' : 'var(--loss)'}44`,
                boxShadow: `0 0 14px ${totalFloating >= 0 ? 'var(--profit-dim)' : 'var(--loss-dim)'}`,
              }}
            >
              {totalFloating >= 0 ? '+' : ''}
              {totalFloating.toFixed(2)} USD
            </div>
          )}
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="space-y-2">
          {[1, 2].map((i) => (
            <div key={i} className="h-14 rounded-xl animate-shimmer" />
          ))}
        </div>
      ) : positions.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center py-8 px-4 text-center rounded-xl"
          style={{ background: 'var(--surface-2)', border: '1px dashed var(--cyber-border)' }}
        >
          <p className="text-xs font-mono font-bold uppercase tracking-widest" style={{ color: 'var(--fg-2)' }}>
            NO ACTIVE POSITIONS
          </p>
          <p className="text-[11px] font-mono mt-1" style={{ color: 'var(--fg-3)' }}>
            {isLive
              ? 'Radar clear — zero open trades in MT5.'
              : 'Launch MT5 and attach TCC_Exness_AutoSync.ex5 to stream live positions.'}
          </p>
        </div>
      ) : (
        <AnimatePresence>
          <div className="space-y-2">
            {positions.map((pos) => {
              const isProfit = pos.floating_pnl >= 0;

              return (
                <motion.div
                  key={pos.ticket}
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-xl transition-all"
                  style={{
                    background: isProfit ? 'rgba(0, 230, 118, 0.06)' : 'rgba(255, 59, 92, 0.06)',
                    border: `1px solid ${isProfit ? 'rgba(0, 230, 118, 0.22)' : 'rgba(255, 59, 92, 0.22)'}`,
                  }}
                >
                  {/* Left: Symbol + Direction */}
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                      style={{ background: pos.direction === 'Long' ? 'var(--profit-dim)' : 'var(--loss-dim)' }}
                    >
                      {pos.direction === 'Long' ? (
                        <TrendingUp size={15} style={{ color: 'var(--profit)' }} />
                      ) : (
                        <TrendingDown size={15} style={{ color: 'var(--loss)' }} />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-black font-mono truncate" style={{ color: 'var(--fg)' }}>
                          {pos.symbol}
                        </p>
                        <span
                          className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded uppercase"
                          style={{
                            background: pos.direction === 'Long' ? 'var(--profit-dim)' : 'var(--loss-dim)',
                            color: pos.direction === 'Long' ? 'var(--profit)' : 'var(--loss)',
                          }}
                        >
                          {pos.direction}
                        </span>
                      </div>
                      <p className="text-[10px] font-mono whitespace-nowrap mt-0.5" style={{ color: 'var(--fg-3)' }}>
                        {pos.volume} lots • #{pos.ticket}
                      </p>
                    </div>
                  </div>

                  {/* Mid: Prices */}
                  <div className="text-center hidden sm:block">
                    <p className="text-[10px] font-mono" style={{ color: 'var(--fg-3)' }}>
                      ENTRY: {pos.open_price.toFixed(pos.symbol.includes('JPY') ? 3 : 5)}
                    </p>
                    <p className="text-[10px] font-mono font-bold" style={{ color: 'var(--cyber-cyan)' }}>
                      MARK: {pos.current_price.toFixed(pos.symbol.includes('JPY') ? 3 : 5)}
                    </p>
                  </div>

                  {/* Mid: Time */}
                  <div className="text-center hidden md:block">
                    <p className="text-[10px] font-mono" style={{ color: 'var(--fg-3)' }}>
                      {formatDate(pos.open_time)}
                    </p>
                    <p className="text-[10px] font-mono" style={{ color: 'var(--fg-2)' }}>
                      {formatTime(pos.open_time)}
                    </p>
                  </div>

                  {/* Right: PnL */}
                  <div className="text-right shrink-0">
                    <p
                      className="text-sm font-black font-mono"
                      style={{ color: isProfit ? 'var(--profit)' : 'var(--loss)' }}
                    >
                      {isProfit ? '+' : ''}
                      {pos.floating_pnl.toFixed(2)}
                    </p>
                    <p className="text-[9px] font-mono uppercase" style={{ color: 'var(--fg-3)' }}>
                      USD FLOAT
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </AnimatePresence>
      )}
    </div>
  );
}
