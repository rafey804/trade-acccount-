'use client';

// =============================================================================
// DisciplineInstruments — Animated Cyber Radar Gauges & 7-Day Matrix
// =============================================================================

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck, Calendar, Flame } from 'lucide-react';

type DisciplineStats = {
  sessionTrades: number;
  dailyLoss: number;
  cooldownActive: boolean;
  weeklyScore: number;
  longestStreak: number;
  dailyStatus: (boolean | null)[];
};

interface Props {
  onStatsLoaded?: (stats: { weeklyScore: number; longestStreak: number }) => void;
}

function MiniArcGauge({
  pct,
  color,
  centerText,
  subText,
}: {
  pct: number;
  color: string;
  centerText: string;
  subText: string;
}) {
  const size = 76;
  const sw = 6;
  const r = (size - sw) / 2;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = circ - (clamped / 100) * circ;

  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface)" strokeWidth={sw} />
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
          transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
          style={{ filter: `drop-shadow(0 0 6px ${color})` }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-sm font-black font-mono leading-none" style={{ color }}>
          {centerText}
        </span>
        <span className="text-[8px] font-mono uppercase mt-0.5" style={{ color: 'var(--fg-3)' }}>
          {subText}
        </span>
      </div>
    </div>
  );
}

export default function DisciplineInstruments({ onStatsLoaded }: Props) {
  const [stats, setStats] = useState<DisciplineStats | null>(null);
  const [habitProgress, setHabitProgress] = useState(0);

  useEffect(() => {
    const loadDiscipline = () => {
      fetch('/api/stats/discipline')
        .then((res) => res.json())
        .then((data) => {
          if (!data.error) {
            setStats(data);
            onStatsLoaded?.({
              weeklyScore: data.weeklyScore ?? 0,
              longestStreak: data.longestStreak ?? 0,
            });
          }
        })
        .catch(() => {});
    };

    const syncHabitProgress = () => {
      const today = new Date().toISOString().split('T')[0];
      const saved = localStorage.getItem(`habits_${today}`);
      if (saved) {
        const checked = JSON.parse(saved);
        const completed = Object.values(checked).filter(Boolean).length;
        setHabitProgress(Math.round((completed / 5) * 100));
      } else {
        setHabitProgress(0);
      }
    };

    loadDiscipline();
    syncHabitProgress();

    const t = setInterval(loadDiscipline, 60_000);
    const h = setInterval(syncHabitProgress, 2_000);
    return () => {
      clearInterval(t);
      clearInterval(h);
    };
  }, [onStatsLoaded]);

  if (!stats) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        <div className="cyber-card lg:col-span-3 h-[260px] animate-shimmer" />
        <div className="cyber-card lg:col-span-2 h-[260px] animate-shimmer" />
      </div>
    );
  }

  const { sessionTrades, dailyLoss, cooldownActive, weeklyScore, longestStreak, dailyStatus } = stats;

  const maxTrades = 4;
  const maxLoss = 5;

  const tradesExceeded = sessionTrades >= maxTrades;
  const lossExceeded = dailyLoss >= maxLoss;
  const isLocked = tradesExceeded || lossExceeded || cooldownActive;

  let readinessScore = habitProgress;
  if (isLocked) readinessScore = 0;

  let readinessText = 'CLEAR TO ENGAGE';
  let readinessColor = 'var(--profit)';
  let readinessBg = 'var(--profit-dim)';

  if (isLocked) {
    readinessText = 'LOCKED — DO NOT TRADE';
    readinessColor = 'var(--loss)';
    readinessBg = 'var(--loss-dim)';
  } else if (habitProgress < 100) {
    readinessText = 'PENDING HABITS CHECKLIST';
    readinessColor = 'var(--gold)';
    readinessBg = 'var(--gold-dim)';
  }

  const daysOfWeek = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
      {/* ── Discipline Radar Instruments Card ── */}
      <div className="cyber-card hud-corners lg:col-span-3 flex flex-col justify-between">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <ShieldCheck size={15} style={{ color: 'var(--cyber-cyan)' }} />
            <h2 className="text-xs font-mono font-bold tracking-widest uppercase" style={{ color: 'var(--cyber-cyan)' }}>
              DISCIPLINE TELEMETRY
            </h2>
          </div>
          <span
            className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full"
            style={{ background: readinessBg, color: readinessColor, border: `1px solid ${readinessColor}` }}
          >
            {readinessScore}/100 READY
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
          {/* Session Trades Gauge */}
          <div
            className="p-3.5 rounded-xl flex flex-col items-center justify-center text-center"
            style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
          >
            <MiniArcGauge
              pct={(sessionTrades / maxTrades) * 100}
              color={tradesExceeded ? 'var(--loss)' : 'var(--cyber-cyan)'}
              centerText={`${sessionTrades}/${maxTrades}`}
              subText="TRADES"
            />
            <span className="text-xs font-bold mt-2.5" style={{ color: 'var(--fg)' }}>
              Session Trades
            </span>
            <span className="text-[10px] font-mono mt-0.5" style={{ color: 'var(--fg-3)' }}>
              London + NY today
            </span>
          </div>

          {/* Daily Loss Limit Gauge */}
          <div
            className="p-3.5 rounded-xl flex flex-col items-center justify-center text-center"
            style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
          >
            <MiniArcGauge
              pct={(dailyLoss / maxLoss) * 100}
              color={lossExceeded ? 'var(--loss)' : dailyLoss > 0 ? 'var(--gold)' : 'var(--profit)'}
              centerText={`$${dailyLoss.toFixed(0)}`}
              subText={`OF $${maxLoss}`}
            />
            <span className="text-xs font-bold mt-2.5" style={{ color: 'var(--fg)' }}>
              Daily Loss Limit
            </span>
            <span className="text-[10px] font-mono mt-0.5" style={{ color: 'var(--fg-3)' }}>
              ${maxLoss} hard ceiling
            </span>
          </div>

          {/* Cooldown Guard Gauge */}
          <div
            className="p-3.5 rounded-xl flex flex-col items-center justify-center text-center"
            style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
          >
            <MiniArcGauge
              pct={100}
              color={cooldownActive ? 'var(--loss)' : 'var(--profit)'}
              centerText={cooldownActive ? 'LOCK' : 'CLEAR'}
              subText="GUARD"
            />
            <span className="text-xs font-bold mt-2.5" style={{ color: 'var(--fg)' }}>
              Cooldown Guard
            </span>
            <span className="text-[10px] font-mono mt-0.5" style={{ color: 'var(--fg-3)' }}>
              {cooldownActive ? '2h revenge lock active' : 'no active lock'}
            </span>
          </div>
        </div>

        {/* Readiness Banner */}
        <div
          className="p-3.5 rounded-xl border flex items-start gap-3"
          style={{ background: readinessBg, borderColor: readinessColor }}
        >
          <span
            className="w-2.5 h-2.5 rounded-full mt-1 shrink-0 animate-pulse-dot"
            style={{ background: readinessColor, boxShadow: `0 0 10px ${readinessColor}` }}
          />
          <div>
            <h3 className="text-xs font-mono font-bold tracking-wide" style={{ color: 'var(--fg)' }}>
              {readinessText} ({readinessScore}/100)
            </h3>
            <p className="text-[11px] mt-1" style={{ color: 'var(--fg-2)' }}>
              {isLocked
                ? 'Your account is locked for the day. Close the platform.'
                : habitProgress < 100
                  ? 'Session active, no cooldown, under loss limit — complete your Daily Checklist to unlock 100%.'
                  : 'All protocols verified. Execute only on A+ confirmation.'}
            </p>
          </div>
        </div>
      </div>

      {/* ── Weekly Discipline Matrix Card ── */}
      <div className="cyber-card hud-corners lg:col-span-2 flex flex-col justify-between">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Calendar size={14} style={{ color: 'var(--cyber-magenta)' }} />
            <h2 className="text-xs font-mono font-bold tracking-widest uppercase" style={{ color: 'var(--cyber-magenta)' }}>
              7-DAY PROTOCOL
            </h2>
          </div>
          <span className="text-[10px] font-mono font-bold" style={{ color: 'var(--fg-3)' }}>
            WEEKLY SCORE
          </span>
        </div>

        <div className="flex flex-col items-center justify-center flex-1 my-2">
          {/* Circular Radar Score */}
          <div className="relative w-28 h-28 mb-5">
            <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
              <path
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                fill="none"
                stroke="var(--surface-2)"
                strokeWidth="3"
              />
              <motion.path
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                fill="none"
                stroke="var(--cyber-cyan)"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={`${weeklyScore}, 100`}
                initial={{ strokeDasharray: '0, 100' }}
                animate={{ strokeDasharray: `${weeklyScore}, 100` }}
                transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
                style={{ filter: 'drop-shadow(0 0 6px var(--cyber-cyan))' }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-black font-mono neon-text-cyan">{weeklyScore}%</span>
              <span className="text-[8px] font-mono uppercase tracking-widest" style={{ color: 'var(--fg-3)' }}>
                7-DAY
              </span>
            </div>
          </div>

          {/* Days Row */}
          <div className="grid grid-cols-7 gap-1.5 w-full">
            {daysOfWeek.map((day, idx) => {
              const status = dailyStatus[idx];
              const isToday = idx === new Date().getDay();
              return (
                <div key={idx} className="flex flex-col items-center gap-1.5">
                  <span className="text-[10px] font-mono font-bold" style={{ color: isToday ? 'var(--cyber-cyan)' : 'var(--fg-3)' }}>
                    {day}
                  </span>
                  <div
                    className="w-full aspect-square max-w-[34px] rounded-lg flex items-center justify-center transition-all"
                    style={{
                      background: status === true ? 'var(--cyber-cyan-dim)' : status === false ? 'var(--loss-dim)' : 'var(--surface-2)',
                      border: isToday ? '1px solid var(--cyber-cyan)' : '1px solid var(--border)',
                      boxShadow: isToday ? '0 0 10px var(--cyber-cyan-dim)' : 'none',
                    }}
                  >
                    {status === true && (
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ background: 'var(--cyber-cyan)', boxShadow: '0 0 8px var(--cyber-cyan)' }}
                      />
                    )}
                    {status === false && (
                      <span className="w-2 h-2 rounded-full" style={{ background: 'var(--loss)' }} />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between pt-3.5 mt-3" style={{ borderTop: '1px solid var(--cyber-border)' }}>
          <span className="text-xs font-mono" style={{ color: 'var(--fg-3)' }}>
            CLEAN STREAK
          </span>
          <span
            className="flex items-center gap-1.5 text-xs font-black font-mono"
            style={{ color: longestStreak > 0 ? 'var(--profit)' : 'var(--fg-2)' }}
          >
            <Flame size={13} />
            {longestStreak} DAYS
          </span>
        </div>
      </div>
    </div>
  );
}
