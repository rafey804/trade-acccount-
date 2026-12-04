'use client';

// =============================================================================
// WinRateCard — Animated Orbital Radar Gauge (Neon Cyan / Profit / Loss)
// =============================================================================

import { motion } from 'framer-motion';
import { Crosshair } from 'lucide-react';
import AnimatedCounter from '@/components/ui/AnimatedCounter';

interface Props {
  winRate: number;
  totalTrades: number;
  loading: boolean;
}

export default function WinRateCard({ winRate, totalTrades, loading }: Props) {
  const size = 104;
  const sw = 7;
  const r = (size - sw * 2) / 2 - 4;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, winRate));
  const offset = circ - (clamped / 100) * circ;

  const color =
    winRate >= 60 ? 'var(--profit)' : winRate >= 45 ? 'var(--cyber-cyan)' : 'var(--loss)';
  const label =
    winRate >= 60 ? 'ELITE PRECISION' : winRate >= 50 ? 'OPTIMAL EDGE' : winRate >= 40 ? 'CALIBRATING' : 'REBUILD';

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.22, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="cyber-card hud-corners flex-1"
    >
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Crosshair size={13} style={{ color: 'var(--cyber-cyan)' }} />
          <p className="text-[10px] font-mono font-bold uppercase tracking-widest" style={{ color: 'var(--cyber-cyan)' }}>
            TARGETING ACCURACY
          </p>
        </div>
        <span
          className="text-[9px] font-mono font-bold px-2 py-0.5 rounded"
          style={{ background: 'var(--surface-2)', color, border: '1px solid var(--cyber-border)' }}
        >
          {label}
        </span>
      </div>

      {loading ? (
        <div className="flex items-center gap-5">
          <div className="rounded-full animate-shimmer shrink-0" style={{ width: size, height: size }} />
          <div className="space-y-2 flex-1">
            <div className="h-7 w-24 animate-shimmer" />
            <div className="h-4 w-32 animate-shimmer" />
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-5">
          {/* Orbital Radar Ring */}
          <div className="relative shrink-0" style={{ width: size, height: size }}>
            {/* Outer slowly spinning dashed telemetry ring */}
            <svg
              width={size}
              height={size}
              className="absolute inset-0 animate-radar-spin-slow pointer-events-none"
            >
              <circle
                cx={size / 2}
                cy={size / 2}
                r={size / 2 - 3}
                fill="none"
                stroke="var(--cyber-border)"
                strokeWidth="1.5"
                strokeDasharray="4 6"
              />
            </svg>

            <svg width={size} height={size}>
              <circle
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke="var(--surface-2)"
                strokeWidth={sw}
              />
              <motion.circle
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={color}
                strokeWidth={sw}
                strokeLinecap="round"
                strokeDasharray={circ}
                initial={{ strokeDashoffset: circ }}
                animate={{ strokeDashoffset: offset }}
                transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1], delay: 0.25 }}
                className="score-ring"
                style={{ filter: `drop-shadow(0 0 8px ${color})` }}
              />
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-lg font-black font-mono leading-none" style={{ color }}>
                {winRate.toFixed(0)}%
              </span>
              <span className="text-[8px] font-mono font-bold tracking-widest mt-1" style={{ color: 'var(--fg-3)' }}>
                WIN RATE
              </span>
            </div>
          </div>

          {/* Stats */}
          <div className="space-y-3 min-w-0 flex-1">
            <div
              className="p-2.5 rounded-xl"
              style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
            >
              <p className="text-[9px] font-mono uppercase tracking-wider mb-0.5" style={{ color: 'var(--fg-3)' }}>
                EXECUTED TRADES
              </p>
              <p className="text-xl font-black font-mono" style={{ color: 'var(--fg)' }}>
                <AnimatedCounter value={totalTrades} decimals={0} />
              </p>
            </div>
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-mono uppercase" style={{ color: 'var(--fg-3)' }}>
                STATUS
              </span>
              <span className="text-xs font-bold font-mono" style={{ color }}>
                {label}
              </span>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}
