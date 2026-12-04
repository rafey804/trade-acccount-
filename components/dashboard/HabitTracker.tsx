'use client';

// =============================================================================
// HabitTracker — Gamified Pre-Session Protocol Checklist
// =============================================================================

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { CheckSquare, Square, Sparkles } from 'lucide-react';

const habitsList = [
  { id: 'sleep',  label: 'Slept 7+ hours' },
  { id: 'news',   label: 'Checked High Impact News' },
  { id: 'mental', label: 'Mental State is Calm & Focused' },
  { id: 'rules',  label: 'Reviewed Trading Rules' },
  { id: 'risk',   label: 'Risk max 2% per trade' },
];

export default function HabitTracker() {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const today = new Date().toISOString().split('T')[0];
    const saved = localStorage.getItem(`habits_${today}`);
    if (saved) {
      setChecked(JSON.parse(saved));
    }
  }, []);

  const toggle = (id: string) => {
    const newChecked = { ...checked, [id]: !checked[id] };
    setChecked(newChecked);
    const today = new Date().toISOString().split('T')[0];
    localStorage.setItem(`habits_${today}`, JSON.stringify(newChecked));
  };

  const completedCount = Object.values(checked).filter(Boolean).length;
  const progress = Math.round((completedCount / habitsList.length) * 100);

  if (!mounted) return <div className="cyber-card h-[240px] animate-shimmer" />;

  return (
    <div className="cyber-card hud-corners h-full flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between mb-3">
          <div>
            <div className="flex items-center gap-1.5">
              <Sparkles size={13} style={{ color: 'var(--cyber-cyan)' }} />
              <h2 className="text-xs font-mono font-bold uppercase tracking-widest" style={{ color: 'var(--cyber-cyan)' }}>
                PRE-FLIGHT CHECKLIST
              </h2>
            </div>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--fg-3)' }}>
              Complete before opening any position
            </p>
          </div>
          <div
            className="text-xs font-black font-mono px-2.5 py-1 rounded-lg"
            style={{
              background: progress === 100 ? 'var(--profit-dim)' : 'var(--cyber-cyan-dim)',
              color: progress === 100 ? 'var(--profit)' : 'var(--cyber-cyan)',
              border: `1px solid ${progress === 100 ? 'var(--profit)' : 'var(--cyber-cyan)'}44`,
            }}
          >
            {progress}%
          </div>
        </div>

        <div
          className="w-full h-1.5 rounded-full overflow-hidden mb-4"
          style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
        >
          <motion.div
            className="h-full rounded-full"
            style={{
              background: progress === 100
                ? 'var(--profit)'
                : 'linear-gradient(90deg, var(--cyber-cyan), var(--cyber-magenta))',
              boxShadow: '0 0 10px var(--cyber-cyan-glow)',
            }}
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.5 }}
          />
        </div>

        <div className="space-y-2">
          {habitsList.map((habit) => {
            const isDone = !!checked[habit.id];
            return (
              <button
                key={habit.id}
                type="button"
                onClick={() => toggle(habit.id)}
                className="w-full flex items-center gap-3 p-2.5 rounded-xl cursor-pointer transition-all text-left"
                style={{
                  background: isDone ? 'var(--profit-dim)' : 'var(--surface-2)',
                  border: `1px solid ${isDone ? 'rgba(0, 230, 118, 0.3)' : 'var(--border)'}`,
                }}
              >
                {isDone ? (
                  <CheckSquare size={16} style={{ color: 'var(--profit)' }} className="shrink-0" />
                ) : (
                  <Square size={16} style={{ color: 'var(--fg-3)' }} className="shrink-0" />
                )}
                <span
                  className={`text-xs font-medium ${isDone ? 'line-through opacity-75' : ''}`}
                  style={{ color: isDone ? 'var(--fg-3)' : 'var(--fg)' }}
                >
                  {habit.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
