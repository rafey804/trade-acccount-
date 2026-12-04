'use client';

// =============================================================================
// AllocationChart — Cyberpunk Neon Donut Allocation HUD
// =============================================================================

import { motion } from 'framer-motion';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import { PieChart as PieIcon } from 'lucide-react';

interface AllocationItem {
  symbol: string;
  value: number;
  percentage: number;
  side: 'Long' | 'Short';
}
interface Props {
  data: AllocationItem[];
  loading: boolean;
}

const COLORS = ['#00F0FF', '#E040FB', '#00E676', '#F5B041', '#3B82F6', '#FF3B5C'];

export default function AllocationChart({ data, loading }: Props) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.28, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="cyber-card hud-corners"
    >
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <PieIcon size={13} style={{ color: 'var(--cyber-magenta)' }} />
          <p className="text-[10px] font-mono font-bold uppercase tracking-widest" style={{ color: 'var(--cyber-magenta)' }}>
            EXPOSURE ALLOCATION
          </p>
        </div>
      </div>

      {loading ? (
        <div className="h-32 animate-shimmer rounded-xl" />
      ) : data.length === 0 ? (
        <div
          className="h-32 flex flex-col items-center justify-center rounded-xl"
          style={{ background: 'var(--surface-2)', border: '1px dashed var(--cyber-border)' }}
        >
          <p className="text-xs font-mono uppercase tracking-wider" style={{ color: 'var(--fg-3)' }}>
            NO ACTIVE EXPOSURE
          </p>
        </div>
      ) : (
        <div className="flex items-center gap-4">
          <div style={{ width: 100, height: 100, flexShrink: 0 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  dataKey="percentage"
                  nameKey="symbol"
                  cx="50%"
                  cy="50%"
                  innerRadius={32}
                  outerRadius={46}
                  paddingAngle={4}
                  strokeWidth={0}
                  animationDuration={1200}
                >
                  {data.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: 'var(--surface-solid)',
                    border: '1px solid var(--cyber-border)',
                    borderRadius: 10,
                    fontSize: 12,
                    fontWeight: 700,
                    color: 'var(--fg)',
                  }}
                  formatter={(v) => [`${Number(v ?? 0).toFixed(1)}%`, 'Weight']}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex-1 space-y-2 min-w-0">
            {data.slice(0, 5).map((item, i) => (
              <div key={item.symbol} className="flex items-center gap-2 text-xs">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ background: COLORS[i % COLORS.length], boxShadow: `0 0 6px ${COLORS[i % COLORS.length]}` }}
                />
                <span className="flex-1 font-mono font-bold truncate" style={{ color: 'var(--fg)' }}>
                  {item.symbol.replace('_USDT', '')}
                </span>
                <span
                  className="font-mono font-bold text-[10px]"
                  style={{ color: item.side === 'Long' ? 'var(--profit)' : 'var(--loss)' }}
                >
                  {item.side.toUpperCase()}
                </span>
                <span className="font-mono text-[11px]" style={{ color: 'var(--fg-3)' }}>
                  {item.percentage.toFixed(1)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}
