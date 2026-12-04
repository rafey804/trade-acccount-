'use client';

// =============================================================================
// GamifiedStatsHUD — Cyberpunk Trader Rank, XP Bar & Achievement Badges
// Powered by real journal & discipline telemetry
// =============================================================================

import { motion } from 'framer-motion';
import { Award, Flame, Shield, Crosshair, Zap, Trophy } from 'lucide-react';
import AnimatedCounter from '@/components/ui/AnimatedCounter';

interface Props {
  totalTrades: number;
  winRate: number;
  weeklyScore: number;
  longestStreak: number;
  loading?: boolean;
}

function getRankTitle(level: number): string {
  if (level >= 10) return 'APEX PHANTOM';
  if (level >= 7) return 'QUANT VANGUARD';
  if (level >= 5) return 'CYBER SNIPER';
  if (level >= 3) return 'TACTICAL OPERATOR';
  if (level >= 2) return 'GRID SCOUT';
  return 'INITIATE RECRUIT';
}

export default function GamifiedStatsHUD({
  totalTrades,
  winRate,
  weeklyScore,
  longestStreak,
  loading = false,
}: Props) {
  const totalXp =
    totalTrades * 30 +
    Math.round(winRate * 2.5) +
    longestStreak * 60 +
    Math.round(weeklyScore * 1.5);

  const xpPerLevel = 300;
  const level = Math.max(1, Math.floor(totalXp / xpPerLevel) + 1);
  const currentLevelXp = totalXp % xpPerLevel;
  const xpPct = Math.min(100, Math.round((currentLevelXp / xpPerLevel) * 100));
  const rankTitle = getRankTitle(level);

  const badges = [
    {
      id: 'first-blood',
      label: 'First Blood',
      desc: '1+ Logged Trade',
      unlocked: totalTrades >= 1,
      icon: Crosshair,
      color: 'var(--cyber-cyan)',
      dim: 'var(--cyber-cyan-dim)',
    },
    {
      id: 'sniper',
      label: 'Sniper 55%+',
      desc: 'Win Rate ≥ 55%',
      unlocked: totalTrades >= 3 && winRate >= 55,
      icon: Zap,
      color: 'var(--profit)',
      dim: 'var(--profit-dim)',
    },
    {
      id: 'guardian',
      label: 'Iron Guard',
      desc: 'Discipline ≥ 70%',
      unlocked: weeklyScore >= 70,
      icon: Shield,
      color: 'var(--cyber-magenta)',
      dim: 'var(--cyber-magenta-dim)',
    },
    {
      id: 'streak',
      label: 'Streak x3',
      desc: '3+ Clean Days',
      unlocked: longestStreak >= 3,
      icon: Flame,
      color: 'var(--gold)',
      dim: 'var(--gold-dim)',
    },
    {
      id: 'veteran',
      label: 'Veteran 25',
      desc: '25+ Executed',
      unlocked: totalTrades >= 25,
      icon: Trophy,
      color: 'var(--cyber-cyan)',
      dim: 'var(--cyber-cyan-dim)',
    },
  ];

  const unlockedCount = badges.filter((b) => b.unlocked).length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.08, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="cyber-card hud-corners flex flex-col justify-between"
    >
      {/* Top Row: Rank & Level */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
        <div className="flex items-center gap-3.5">
          <div
            className="w-12 h-12 rounded-xl flex flex-col items-center justify-center shrink-0 relative"
            style={{
              background: 'linear-gradient(135deg, var(--cyber-cyan-dim), var(--cyber-magenta-dim))',
              border: '1px solid rgba(0, 240, 255, 0.38)',
              boxShadow: '0 0 20px var(--cyber-cyan-dim)',
            }}
          >
            <span className="text-[9px] font-mono font-bold uppercase" style={{ color: 'var(--cyber-cyan)' }}>
              LVL
            </span>
            <span className="text-lg font-black leading-none" style={{ color: 'var(--fg)' }}>
              {loading ? '--' : String(level).padStart(2, '0')}
            </span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <Award size={13} style={{ color: 'var(--cyber-cyan)' }} />
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest" style={{ color: 'var(--cyber-cyan)' }}>
                TRADER RANK
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-black tracking-wide gradient-text-cyber mt-0.5">
              {loading ? 'SYNCHRONIZING...' : rankTitle}
            </h3>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-left sm:text-right">
            <p className="text-[10px] font-mono uppercase tracking-wider" style={{ color: 'var(--fg-3)' }}>
              TOTAL XP
            </p>
            <p className="text-base font-black font-mono neon-text-cyan">
              {loading ? '---' : <AnimatedCounter value={totalXp} decimals={0} />} XP
            </p>
          </div>
          <div
            className="px-3 py-1.5 rounded-xl text-center"
            style={{
              background: 'var(--surface-2)',
              border: '1px solid var(--cyber-border)',
            }}
          >
            <p className="text-[9px] font-mono uppercase" style={{ color: 'var(--fg-3)' }}>
              BADGES
            </p>
            <p className="text-xs font-black font-mono" style={{ color: 'var(--fg)' }}>
              {unlockedCount}/{badges.length}
            </p>
          </div>
        </div>
      </div>

      {/* XP Progress Bar */}
      <div className="mb-4">
        <div className="flex items-center justify-between text-[10px] font-mono mb-1.5">
          <span style={{ color: 'var(--fg-3)' }}>NEXT LEVEL PROGRESS</span>
          <span style={{ color: 'var(--cyber-cyan)' }}>
            {currentLevelXp} / {xpPerLevel} XP ({xpPct}%)
          </span>
        </div>
        <div
          className="h-2 w-full rounded-full overflow-hidden p-[1px]"
          style={{
            background: 'var(--surface-2)',
            border: '1px solid var(--cyber-border)',
          }}
        >
          <motion.div
            className="h-full rounded-full relative"
            style={{
              background: 'linear-gradient(90deg, var(--cyber-cyan), var(--cyber-magenta))',
              boxShadow: '0 0 12px var(--cyber-cyan-glow)',
            }}
            initial={{ width: 0 }}
            animate={{ width: `${xpPct}%` }}
            transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
          />
        </div>
      </div>

      {/* Achievement Badges Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {badges.map((b) => {
          const Icon = b.icon;
          return (
            <div
              key={b.id}
              className="flex items-center gap-2 p-2 rounded-xl transition-all duration-200"
              style={{
                background: b.unlocked ? b.dim : 'var(--surface-2)',
                border: `1px solid ${b.unlocked ? b.color : 'var(--border)'}`,
                opacity: b.unlocked ? 1 : 0.45,
                boxShadow: b.unlocked ? `0 0 14px ${b.dim}` : 'none',
              }}
              title={b.desc}
            >
              <div
                className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                style={{
                  background: b.unlocked ? 'rgba(0,0,0,0.28)' : 'transparent',
                  color: b.unlocked ? b.color : 'var(--fg-3)',
                }}
              >
                <Icon size={13} />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold truncate" style={{ color: b.unlocked ? 'var(--fg)' : 'var(--fg-3)' }}>
                  {b.label}
                </p>
                <p className="text-[8px] font-mono truncate" style={{ color: 'var(--fg-3)' }}>
                  {b.unlocked ? 'UNLOCKED' : b.desc}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}

