'use client';

// =============================================================================
// PnLCards — Cyberpunk HUD Profit & Loss Matrix
// =============================================================================

import { motion } from 'framer-motion';
import { TrendingUp, TrendingDown, Activity } from 'lucide-react';
import AnimatedCounter from '@/components/ui/AnimatedCounter';

interface Props {
  unrealizedPnl: number;
  realizedToday: number;
  realizedWeek: number;
  realizedMonth: number;
  loading: boolean;
}

export default function PnLCards({
  unrealizedPnl,
  realizedToday,
  realizedWeek,
  realizedMonth,
  loading,
}: Props) {
  const items = [
    { label: 'Unrealized P&L', value: unrealizedPnl, live: true },
    { label: 'Today',          value: realizedToday },
    { label: 'This Week',      value: realizedWeek },
    { label: 'This Month',     value: realizedMonth },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.14, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="cyber-card hud-corners"
    >
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Activity size={14} style={{ color: 'var(--cyber-cyan)' }} />
          <p className="text-[10px] font-mono font-bold uppercase tracking-widest" style={{ color: 'var(--cyber-cyan)' }}>
            PROFIT & LOSS MATRIX
          </p>
        </div>
        <span className="text-[10px] font-mono uppercase" style={{ color: 'var(--fg-3)' }}>
          SYNCED // JOURNAL
        </span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {items.map((item) => {
          const pos = item.value > 0;
          const neg = item.value < 0;
          const zero = item.value === 0;
          const col = pos ? 'var(--profit)' : neg ? 'var(--loss)' : 'var(--fg-2)';
          const bg = pos ? 'var(--profit-dim)' : neg ? 'var(--loss-dim)' : 'var(--surface-2)';
          const borderCol = pos ? 'rgba(0, 230, 118, 0.25)' : neg ? 'rgba(255, 59, 92, 0.25)' : 'var(--border)';

          return (
            <div
              key={item.label}
              className="rounded-xl p-3.5 sm:p-4 transition-all duration-200"
              style={{
                background: bg,
                border: `1px solid ${borderCol}`,
                boxShadow: !zero ? `0 0 18px ${bg}` : 'none',
              }}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider" style={{ color: 'var(--fg-2)' }}>
                  {item.label}
                </span>
                {item.live && (
                  <span
                    className="w-2 h-2 rounded-full animate-pulse-dot"
                    style={{ background: col, boxShadow: `0 0 8px ${col}` }}
                  />
                )}
              </div>

              {loading ? (
                <div className="h-7 w-24 animate-shimmer mt-1" />
              ) : (
                <div className="flex items-center gap-1.5" style={{ color: col }}>
                  {pos && !zero && <TrendingUp size={15} strokeWidth={2.5} />}
                  {neg && <TrendingDown size={15} strokeWidth={2.5} />}
                  <span className="text-lg sm:text-xl font-black font-mono">
                    <AnimatedCounter
                      value={Math.abs(item.value)}
                      prefix={pos && !zero ? '+$' : neg ? '-$' : '$'}
                      decimals={2}
                    />
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}
