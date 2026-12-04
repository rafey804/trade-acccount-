'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { FlaskConical, Zap } from 'lucide-react';
import PageTransition from '@/components/ui/PageTransition';
import { BacktestProvider, useBacktest } from '@/components/backtest/BacktestProvider';
import ControlBar from '@/components/backtest/ControlBar';
import WinnerBanner from '@/components/backtest/WinnerBanner';
import ComparisonMatrix from '@/components/backtest/ComparisonMatrix';
import EquityCurveChart from '@/components/backtest/EquityCurveChart';
import SessionBreakdownChart from '@/components/backtest/SessionBreakdownChart';
import MonthlyReturnsChart from '@/components/backtest/MonthlyReturnsChart';
import TradeInspector from '@/components/backtest/TradeInspector';

function BacktestLabContent() {
  const { results, loading } = useBacktest();

  return (
    <div className="cyber-grid-bg">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="mb-6"
      >
        <div className="flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ background: 'var(--cyber-cyan-dim)', boxShadow: '0 0 20px var(--cyber-cyan-dim)' }}
          >
            <FlaskConical size={20} style={{ color: 'var(--cyber-cyan)' }} />
          </div>
          <div>
            <h1 className="text-2xl font-black gradient-text-cyber">Backtest Lab</h1>
            <div className="flex items-center gap-2 mt-0.5">
              <Zap size={10} style={{ color: 'var(--cyber-cyan)' }} />
              <p className="text-xs font-medium" style={{ color: 'var(--fg-3)' }}>
                Institutional Multi-Strategy SMC/ICT Quant Engine & Prop-Firm Simulator
              </p>
            </div>
          </div>
        </div>
      </motion.div>

      <ControlBar />

      {loading && !results && (
        <div className="space-y-4">
          <div className="h-32 animate-shimmer rounded-2xl" />
          <div className="h-72 animate-shimmer rounded-2xl" />
        </div>
      )}

      {results && (
        <>
          <WinnerBanner />
          <ComparisonMatrix />
          <EquityCurveChart />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SessionBreakdownChart />
            <MonthlyReturnsChart />
          </div>
          <TradeInspector />
        </>
      )}
    </div>
  );
}

export default function BacktestLabPage() {
  return (
    <PageTransition>
      <BacktestProvider>
        <BacktestLabContent />
      </BacktestProvider>
    </PageTransition>
  );
}

