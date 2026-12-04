'use client';

// =============================================================================
// BalanceCards — Cyberpunk Glassmorphism HUD Cards
// =============================================================================

import { motion } from 'framer-motion';
import { Wallet, Shield, Cpu } from 'lucide-react';
import AnimatedCounter from '@/components/ui/AnimatedCounter';
import type { AccountOverview } from '@/lib/types';

interface Props {
  data: AccountOverview | null;
  loading: boolean;
}

const cards = [
  { key: 'totalEquity',      label: 'Total Equity',      tag: 'USDT',   icon: Wallet, accent: 'var(--cyber-cyan)',    dim: 'var(--cyber-cyan-dim)' },
  { key: 'availableBalance', label: 'Available Balance', tag: 'FREE',   icon: Shield, accent: 'var(--profit)',        dim: 'var(--profit-dim)' },
  { key: 'marginUsed',       label: 'Margin Used',       tag: 'LOCKED', icon: Cpu,    accent: 'var(--cyber-magenta)', dim: 'var(--cyber-magenta-dim)' },
];

export default function BalanceCards({ data, loading }: Props) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      {cards.map((card, i) => {
        const Icon = card.icon;
        return (
          <motion.div
            key={card.key}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.06 + i * 0.07, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="cyber-card hud-corners"
          >
            <div className="flex items-center justify-between mb-3.5">
              <div className="flex items-center gap-2">
                <div
                  className="w-7 h-7 rounded-lg flex items-center justify-center"
                  style={{ background: card.dim, color: card.accent }}
                >
                  <Icon size={14} />
                </div>
                <p className="text-[10px] font-mono font-bold uppercase tracking-widest" style={{ color: 'var(--fg-2)' }}>
                  {card.label}
                </p>
              </div>
              <span
                className="text-[9px] font-mono font-bold px-2 py-0.5 rounded"
                style={{ background: card.dim, color: card.accent, border: `1px solid ${card.accent}33` }}
              >
                {card.tag}
              </span>
            </div>

            {loading ? (
              <div className="h-9 w-36 animate-shimmer" />
            ) : data ? (
              <div className="text-2xl sm:text-3xl font-black font-mono tracking-tight stat-value-shine">
                <AnimatedCounter
                  value={(data[card.key as keyof AccountOverview] as number) || 0}
                  prefix="$"
                  decimals={2}
                />
              </div>
            ) : (
              <div className="text-2xl font-black font-mono" style={{ color: 'var(--fg-3)' }}>
                $0.00
              </div>
            )}

            {/* Margin usage bar */}
            {!loading && data && card.key === 'marginUsed' && data.totalEquity > 0 && (
              <div className="mt-4">
                <div className="flex justify-between mb-1.5">
                  <span className="text-[10px] font-mono uppercase" style={{ color: 'var(--fg-3)' }}>
                    MARGIN LOAD
                  </span>
                  <span className="text-[11px] font-mono font-bold" style={{ color: card.accent }}>
                    {((data.marginUsed / data.totalEquity) * 100).toFixed(1)}%
                  </span>
                </div>
                <div className="progress-track">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.min((data.marginUsed / data.totalEquity) * 100, 100)}%` }}
                    transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
                    className="h-full rounded-full"
                    style={{ background: card.accent, boxShadow: `0 0 10px ${card.accent}` }}
                  />
                </div>
              </div>
            )}

            {!loading && !data && (
              <p className="text-[10px] font-mono mt-2" style={{ color: 'var(--fg-3)' }}>
                AWAITING EXNESS TELEMETRY
              </p>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}
