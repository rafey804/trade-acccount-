'use client';

// =============================================================================
// Dashboard — Futuristic Cyberpunk Trading Command Center (Dark HUD)
// Real journal & Exness MT5 telemetry, animated radar gauges, gamified XP
// =============================================================================

import { useEffect, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Cpu, ExternalLink, ShieldAlert, Zap } from 'lucide-react';
import PageTransition from '@/components/ui/PageTransition';
import BalanceCards from '@/components/dashboard/BalanceCards';
import PnLCards from '@/components/dashboard/PnLCards';
import EquityCurve from '@/components/dashboard/EquityCurve';
import WinRateCard from '@/components/dashboard/WinRateCard';
import AllocationChart from '@/components/dashboard/AllocationChart';
import RiskCalculator from '@/components/dashboard/RiskCalculator';
import MarketNews from '@/components/dashboard/MarketNews';
import EconomicCalendar from '@/components/dashboard/EconomicCalendar';
import SessionClocks from '@/components/dashboard/SessionClocks';
import GamifiedStatsHUD from '@/components/dashboard/GamifiedStatsHUD';
import MiniChart from '@/components/dashboard/MiniChart';
import HabitTracker from '@/components/dashboard/HabitTracker';
import QuickLogTrade from '@/components/dashboard/QuickLogTrade';
import DisciplineInstruments from '@/components/dashboard/DisciplineInstruments';
import LiveTrades from '@/components/dashboard/LiveTrades';
import type { EquitySnapshot } from '@/lib/types';

const up = (delay = 0) => ({
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
  transition: { delay, duration: 0.5, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] },
});

interface AllocationItem {
  symbol: string;
  value: number;
  percentage: number;
  side: 'Long' | 'Short';
}

export default function DashboardPage() {
  const [winRate, setWinRate]         = useState(0);
  const [totalTrades, setTotalTrades] = useState(0);
  const [realizedToday, setToday]     = useState(0);
  const [realizedWeek, setWeek]       = useState(0);
  const [realizedMonth, setMonth]     = useState(0);
  const [snapshots]                   = useState<EquitySnapshot[]>([]);
  const [loading, setLoading]         = useState(true);

  // Discipline stats for Gamified HUD
  const [weeklyScore, setWeeklyScore]     = useState(0);
  const [longestStreak, setLongestStreak] = useState(0);

  // Live MT5 Data
  const [accountMetrics, setAccountMetrics] = useState<any>(null);
  const [livePnl, setLivePnl]               = useState(0);
  const [allocationData, setAllocationData] = useState<AllocationItem[]>([]);

  const [dateStr, setDateStr] = useState('SYNCHRONIZING...');

  useEffect(() => {
    setDateStr(
      new Date().toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }).toUpperCase()
    );
  }, []);

  const fetchStats = useCallback(async () => {
    try {
      const res = await fetch('/api/analytics');
      if (res.ok) {
        const d = await res.json();
        setWinRate(d.overallWinRate || 0);
        setTotalTrades(d.totalTrades || 0);
        setToday(d.realizedToday || 0);
        setWeek(d.realizedWeek || 0);
        setMonth(d.realizedMonth || 0);
      }
    } catch {
      /* silent */
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchLive = useCallback(async () => {
    try {
      const res = await fetch('/api/exness/live-positions');
      if (res.ok) {
        const d = await res.json();

        let overview = null;
        if (d.accountMetrics) {
          overview = {
            totalEquity: d.accountMetrics.equity,
            availableBalance: d.accountMetrics.balance,
            marginUsed: d.accountMetrics.margin_used,
            unrealizedPnl: d.totalFloating,
            currency: 'USD',
          };
        }

        // Build live exposure allocation from open positions
        const posList = Array.isArray(d.positions) ? d.positions : [];
        if (posList.length > 0) {
          const totalVol = posList.reduce((sum: number, p: any) => sum + (Number(p.volume) || 0), 0);
          const bySymbol = new Map<string, { vol: number; side: 'Long' | 'Short' }>();
          for (const p of posList) {
            const existing = bySymbol.get(p.symbol);
            const vol = Number(p.volume) || 0;
            if (existing) {
              existing.vol += vol;
            } else {
              bySymbol.set(p.symbol, { vol, side: p.direction === 'Short' ? 'Short' : 'Long' });
            }
          }
          const alloc: AllocationItem[] = Array.from(bySymbol.entries()).map(([symbol, info]) => ({
            symbol,
            value: info.vol,
            percentage: totalVol > 0 ? (info.vol / totalVol) * 100 : 0,
            side: info.side,
          }));
          setAllocationData(alloc);
        } else {
          setAllocationData([]);
        }

        setAccountMetrics(overview);
        setLivePnl(d.totalFloating || 0);
      }
    } catch {
      /* silent */
    }
  }, []);

  useEffect(() => {
    fetchStats();
    fetchLive();
    const iv1 = setInterval(fetchStats, 30_000);
    const iv2 = setInterval(fetchLive, 5_000);
    return () => {
      clearInterval(iv1);
      clearInterval(iv2);
    };
  }, [fetchStats, fetchLive]);

  const handleDisciplineLoaded = useCallback((s: { weeklyScore: number; longestStreak: number }) => {
    setWeeklyScore(s.weeklyScore);
    setLongestStreak(s.longestStreak);
  }, []);

  return (
    <PageTransition>
      <div className="space-y-5">
        {/* ── HUD Command Header & Broker Bar ───────────────────── */}
        <motion.div
          {...up(0)}
          className="cyber-card-glow hud-corners cyber-scan-line !p-4 sm:!p-5"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            {/* Left: Command Title + Telemetry */}
            <div className="flex items-start sm:items-center gap-3.5">
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  background: 'var(--cyber-cyan-dim)',
                  border: '1px solid rgba(0, 240, 255, 0.35)',
                  boxShadow: '0 0 22px var(--cyber-cyan-dim)',
                }}
              >
                <Cpu size={20} style={{ color: 'var(--cyber-cyan)' }} />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg sm:text-2xl font-black tracking-tight gradient-text-cyber">
                    COMMAND CENTER
                  </h1>
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase"
                    style={{
                      background: accountMetrics ? 'var(--profit-dim)' : 'var(--cyber-cyan-dim)',
                      color: accountMetrics ? 'var(--profit)' : 'var(--cyber-cyan)',
                      border: `1px solid ${accountMetrics ? 'var(--profit)' : 'var(--cyber-cyan)'}44`,
                    }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full animate-pulse-dot"
                      style={{ background: accountMetrics ? 'var(--profit)' : 'var(--cyber-cyan)' }}
                    />
                    {accountMetrics ? 'EXNESS MT5 LIVE' : 'EXNESS STANDBY'}
                  </span>
                </div>
                <p className="text-[10px] sm:text-[11px] font-mono tracking-wider mt-1" style={{ color: 'var(--fg-3)' }}>
                  {dateStr} // FOCUS: XAUUSD &amp; BTCUSD
                </p>
              </div>
            </div>

            {/* Right: Instrument Pills + Action Tools */}
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className="text-[11px] font-mono font-bold px-2.5 py-1.5 rounded-lg"
                style={{
                  background: 'var(--surface-2)',
                  color: 'var(--cyber-cyan)',
                  border: '1px solid var(--cyber-border)',
                }}
              >
                BTC/USD
              </span>
              <span
                className="text-[11px] font-mono font-bold px-2.5 py-1.5 rounded-lg"
                style={{
                  background: 'var(--surface-2)',
                  color: 'var(--gold)',
                  border: '1px solid var(--gold-border)',
                }}
              >
                XAU/USD
              </span>
              <RiskCalculator />
              <QuickLogTrade />
              <a
                href="https://www.exness.com"
                target="_blank"
                rel="noopener noreferrer"
                className="btn-cyber"
              >
                <span>Open Exness</span>
                <ExternalLink size={12} />
              </a>
            </div>
          </div>
        </motion.div>

        {/* ── Hero Telemetry: Session Radar + Gamified Trader HUD ── */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-5">
            <SessionClocks />
          </div>
          <div className="xl:col-span-7">
            <GamifiedStatsHUD
              totalTrades={totalTrades}
              winRate={winRate}
              weeklyScore={weeklyScore}
              longestStreak={longestStreak}
              loading={loading}
            />
          </div>
        </div>

        {/* ── Balance & Margin Telemetry ────────────────────────── */}
        <BalanceCards data={accountMetrics} loading={loading && !accountMetrics} />

        {/* ── Profit & Loss Matrix ──────────────────────────────── */}
        <PnLCards
          unrealizedPnl={livePnl}
          realizedToday={realizedToday}
          realizedWeek={realizedWeek}
          realizedMonth={realizedMonth}
          loading={loading && !accountMetrics}
        />

        {/* ── Charts & Orbital Radar Gauges ─────────────────────── */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-8">
            <EquityCurve snapshots={snapshots} loading={loading} />
          </div>
          <div className="xl:col-span-4 flex flex-col gap-5">
            <WinRateCard winRate={winRate} totalTrades={totalTrades} loading={loading} />
            <AllocationChart data={allocationData} loading={loading} />
          </div>
        </div>

        {/* ── Live Open Trades Stream ───────────────────────────── */}
        <motion.div {...up(0.15)}>
          <LiveTrades />
        </motion.div>

        {/* ── Market Intelligence Terminal ──────────────────────── */}
        <motion.div {...up(0.2)}>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <MiniChart />
            <MarketNews />
            <EconomicCalendar />
          </div>
        </motion.div>

        {/* ── Discipline Radar & Weekly Protocol ────────────────── */}
        <motion.div {...up(0.25)}>
          <DisciplineInstruments onStatsLoaded={handleDisciplineLoaded} />
        </motion.div>

        {/* ── Pre-Flight Checklist & Engagement Rules ───────────── */}
        <motion.div {...up(0.3)}>
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-5">
              <HabitTracker />
            </div>
            <div className="cyber-card hud-corners xl:col-span-7 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <ShieldAlert size={14} style={{ color: 'var(--cyber-magenta)' }} />
                    <p
                      className="text-[10px] font-mono font-bold uppercase tracking-widest"
                      style={{ color: 'var(--cyber-magenta)' }}
                    >
                      RULES OF ENGAGEMENT
                    </p>
                  </div>
                  <span className="flex items-center gap-1 text-[10px] font-mono" style={{ color: 'var(--fg-3)' }}>
                    <Zap size={11} style={{ color: 'var(--cyber-cyan)' }} />
                    NON-NEGOTIABLE
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {[
                    'Only XAU/USD (Gold) & BTC/USD — no altcoins',
                    'Max 2 trades per session (London 12–5 PM, NY 6–11 PM PKT)',
                    'Risk max 2% per trade ($2 on $100 account)',
                    '2-hour cooldown after any loss — no revenge trading',
                    'Daily loss limit $5 — hit it, close the platform',
                    'Only trade when setup clearly confirms entry',
                  ].map((rule, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-3 p-3 rounded-xl transition-all"
                      style={{
                        background: 'var(--surface-2)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      <span
                        className="mt-0.5 w-5 h-5 rounded-lg flex items-center justify-center text-[10px] font-mono font-black shrink-0"
                        style={{
                          background: 'var(--cyber-cyan-dim)',
                          color: 'var(--cyber-cyan)',
                          border: '1px solid rgba(0, 240, 255, 0.3)',
                        }}
                      >
                        0{i + 1}
                      </span>
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--fg-2)' }}>
                        {rule}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </PageTransition>
  );
}
