'use client';

// =============================================================================
// SessionClocks — Animated Cyberpunk Radar Session HUD
// =============================================================================

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Radio } from 'lucide-react';

function describeArc(x: number, y: number, radius: number, startAngle: number, endAngle: number) {
  const polarToCartesian = (centerX: number, centerY: number, r: number, angleInDegrees: number) => {
    const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180.0;
    return {
      x: centerX + r * Math.cos(angleInRadians),
      y: centerY + r * Math.sin(angleInRadians),
    };
  };

  const start = polarToCartesian(x, y, radius, endAngle);
  const end = polarToCartesian(x, y, radius, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';

  return ['M', start.x, start.y, 'A', radius, radius, 0, largeArcFlag, 0, end.x, end.y].join(' ');
}

type Session = {
  name: string;
  label: string;
  color: string;
  startHour: number;
  endHour: number;
};

const sessions: Session[] = [
  { name: 'Asia',     label: '04:00 - 12:00', color: '#64748B', startHour: 4,  endHour: 12 },
  { name: 'London',   label: '12:00 - 21:00', color: '#00F0FF', startHour: 12, endHour: 21 },
  { name: 'New York', label: '17:00 - 02:00', color: '#E040FB', startHour: 17, endHour: 26 },
];

export default function SessionClocks() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  if (!now) {
    return (
      <div className="cyber-card h-full min-h-[240px] flex items-center justify-center">
        <span className="text-xs font-mono neon-text-cyan animate-pulse">INITIALIZING RADAR...</span>
      </div>
    );
  }

  const currentHour = now.getHours() + now.getMinutes() / 60;
  const timeString = now.toTimeString().slice(0, 5);
  const secString = now.toTimeString().slice(6, 8);
  const currentAngle = (currentHour / 24) * 360;
  const isWeekend = now.getDay() === 0 || now.getDay() === 6;

  const isSessionActive = (s: Session) => {
    if (isWeekend) return false;
    const h = currentHour < 4 ? currentHour + 24 : currentHour;
    return h >= s.startHour && h < s.endHour;
  };

  const activeSessions = sessions.filter(isSessionActive);
  const isOverlap = activeSessions.length >= 2;

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.04, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="cyber-card hud-corners h-full flex flex-col justify-between"
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Radio size={14} style={{ color: 'var(--cyber-cyan)' }} className="animate-pulse" />
          <span className="text-[10px] font-mono font-bold uppercase tracking-widest" style={{ color: 'var(--cyber-cyan)' }}>
            SESSION RADAR
          </span>
        </div>
        <span
          className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full uppercase"
          style={{
            background: isWeekend
              ? 'var(--loss-dim)'
              : isOverlap
                ? 'var(--cyber-magenta-dim)'
                : activeSessions.length > 0
                  ? 'var(--cyber-cyan-dim)'
                  : 'var(--surface-2)',
            color: isWeekend
              ? 'var(--loss)'
              : isOverlap
                ? 'var(--cyber-magenta)'
                : activeSessions.length > 0
                  ? 'var(--cyber-cyan)'
                  : 'var(--fg-3)',
            border: '1px solid var(--cyber-border)',
          }}
        >
          {isWeekend ? 'MARKETS CLOSED' : isOverlap ? 'KILLZONE OVERLAP' : activeSessions[0]?.name ? `${activeSessions[0].name} LIVE` : 'STANDBY'}
        </span>
      </div>

      {/* Radar + Legend */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 my-auto">
        {/* Animated Radar Gauge */}
        <div className="relative w-[166px] h-[166px] shrink-0">
          {/* Rotating Radar Sweep Conic Beam */}
          <div
            className="absolute inset-[14px] rounded-full animate-radar-spin pointer-events-none opacity-35"
            style={{
              background: 'conic-gradient(from 0deg, rgba(0, 240, 255, 0.55) 0deg, rgba(0, 240, 255, 0.08) 45deg, transparent 90deg, transparent 360deg)',
            }}
          />

          <svg width="166" height="166" viewBox="0 0 180 180" className="relative z-10">
            {/* Concentric Radar Rings */}
            <circle cx="90" cy="90" r="76" fill="none" stroke="var(--surface-2)" strokeWidth="10" />
            <circle cx="90" cy="90" r="60" fill="none" stroke="var(--cyber-border)" strokeWidth="1" strokeDasharray="3 4" />
            <circle cx="90" cy="90" r="42" fill="none" stroke="var(--cyber-border)" strokeWidth="1" strokeDasharray="2 5" />

            {/* Crosshairs */}
            <line x1="90" y1="14" x2="90" y2="166" stroke="var(--cyber-border)" strokeWidth="1" opacity="0.5" />
            <line x1="14" y1="90" x2="166" y2="90" stroke="var(--cyber-border)" strokeWidth="1" opacity="0.5" />

            {/* Session Arcs */}
            {!isWeekend &&
              sessions.map((s) => {
                const startA = (s.startHour / 24) * 360;
                let endA = (s.endHour / 24) * 360;
                if (endA < startA) endA += 360;
                const d = describeArc(90, 90, 76, startA, endA);
                const active = isSessionActive(s);

                return (
                  <path
                    key={s.name}
                    d={d}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={active ? '10' : '7'}
                    strokeLinecap="round"
                    style={{
                      opacity: active ? 1 : 0.45,
                      filter: active ? `drop-shadow(0 0 6px ${s.color})` : 'none',
                    }}
                  />
                );
              })}
          </svg>

          {/* Current Time Dot */}
          <motion.div
            className="absolute inset-0 pointer-events-none z-20"
            initial={{ rotate: 0 }}
            animate={{ rotate: currentAngle }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          >
            <div
              className="absolute top-[7px] left-1/2 -translate-x-1/2 w-[13px] h-[13px] rounded-full"
              style={{
                background: 'var(--cyber-cyan)',
                border: '2px solid var(--surface-solid)',
                boxShadow: '0 0 12px var(--cyber-cyan)',
              }}
            />
          </motion.div>

          {/* Center Digital Clock */}
          <div className="absolute inset-0 flex flex-col items-center justify-center z-20">
            <div className="flex items-baseline gap-0.5">
              <span className="text-xl font-black font-mono tracking-tight" style={{ color: 'var(--fg)' }}>
                {timeString}
              </span>
              <span className="text-[10px] font-mono font-bold" style={{ color: 'var(--cyber-cyan)' }}>
                :{secString}
              </span>
            </div>
            <span className="text-[9px] font-mono font-bold tracking-widest uppercase mt-0.5" style={{ color: 'var(--fg-3)' }}>
              PKT UTC+5
            </span>
          </div>
        </div>

        {/* Session Status List */}
        <div className="flex-1 w-full space-y-2">
          {sessions.map((s) => {
            const active = isSessionActive(s);
            return (
              <div
                key={s.name}
                className="flex items-center justify-between px-3 py-2 rounded-xl transition-all"
                style={{
                  background: active ? 'rgba(0, 240, 255, 0.08)' : 'var(--surface-2)',
                  border: `1px solid ${active ? s.color : 'var(--border)'}`,
                  boxShadow: active ? `0 0 12px ${s.color}25` : 'none',
                }}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full ${active ? 'animate-pulse-dot' : ''}`}
                    style={{
                      background: s.color,
                      boxShadow: active ? `0 0 8px ${s.color}` : 'none',
                    }}
                  />
                  <span className="text-xs font-bold" style={{ color: active ? 'var(--fg)' : 'var(--fg-2)' }}>
                    {s.name}
                  </span>
                </div>
                <span className="text-[10px] font-mono" style={{ color: active ? 'var(--cyber-cyan)' : 'var(--fg-3)' }}>
                  {s.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </motion.div>
  );
}
