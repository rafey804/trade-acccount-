'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { BacktestConfig, BacktestResults } from '@/lib/backtest-types';

interface BacktestContextValue {
  results: BacktestResults | null;
  loading: boolean;
  progress: string;
  error: string | null;
  config: BacktestConfig;
  datasets: string[];
  selectedStrategy: string | null;
  uploadedFile: File | null;
  setUploadedFile: (file: File | null) => void;
  updateConfig: (patch: Partial<BacktestConfig>) => void;
  setSelectedStrategy: (name: string | null) => void;
  runBacktest: (fileOverride?: File | null) => Promise<void>;
}

const DEFAULT_CONFIG: BacktestConfig = {
  symbol: 'XAUUSD',
  risk_per_trade: 0.005,
  starting_balance: 100000,
  max_drawdown_pct: 0.03,
  daily_loss_limit_pct: 0.03,
  spread: 0.25,
  commission: 7.0,
  dataset_name: 'XAUUSD_1m_sample.csv',
};

const BacktestContext = createContext<BacktestContextValue | undefined>(undefined);

export function BacktestProvider({ children }: { children: React.ReactNode }) {
  const [results, setResults] = useState<BacktestResults | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [progress, setProgress] = useState<string>('Idle');
  const [error, setError] = useState<string | null>(null);
  const [config, setConfig] = useState<BacktestConfig>(DEFAULT_CONFIG);
  const [datasets, setDatasets] = useState<string[]>(['XAUUSD_1m_sample.csv']);
  const [selectedStrategy, setSelectedStrategy] = useState<string | null>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);

  const updateConfig = useCallback((patch: Partial<BacktestConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  // Load cached results + available datasets on mount
  useEffect(() => {
    const init = async () => {
      try {
        const [dsRes, resRes] = await Promise.all([
          fetch('/api/backtest/datasets'),
          fetch('/api/backtest/results'),
        ]);
        if (dsRes.ok) {
          const dsJson = await dsRes.json();
          if (Array.isArray(dsJson.datasets) && dsJson.datasets.length > 0) {
            setDatasets(dsJson.datasets);
          }
        }
        if (resRes.ok) {
          const data: BacktestResults = await resRes.json();
          setResults(data);
          if (data.strategy_results?.length > 0) {
            setSelectedStrategy(data.strategy_results[0].strategy_name);
          }
        }
      } catch {
        // Ignore initial cache miss
      }
    };
    init();
  }, []);

  const runBacktest = useCallback(
    async (fileOverride?: File | null) => {
      const targetFile = fileOverride !== undefined ? fileOverride : uploadedFile;
      setLoading(true);
      setError(null);
      setProgress('Uploading & Resampling Multi-TF OHLCV...');

      try {
        const formData = new FormData();
        if (targetFile) {
          formData.append('file', targetFile);
        }
        formData.append('dataset_name', config.dataset_name || 'XAUUSD_1m_sample.csv');
        formData.append('symbol', config.symbol);
        formData.append('risk_per_trade', String(config.risk_per_trade));
        formData.append('starting_balance', String(config.starting_balance));
        formData.append('max_drawdown_pct', String(config.max_drawdown_pct));
        formData.append('daily_loss_limit_pct', String(config.daily_loss_limit_pct));
        formData.append('spread', String(config.spread));
        formData.append('commission', String(config.commission));

        setProgress('Running 5 Institutional SMC/ICT Strategies...');
        const res = await fetch('/api/backtest/run', {
          method: 'POST',
          body: formData,
        });

        const payload = await res.json();
        if (!res.ok) {
          throw new Error(payload?.error || payload?.detail || 'Backtest execution failed');
        }

        setResults(payload as BacktestResults);
        if (payload.strategy_results?.length > 0) {
          setSelectedStrategy(payload.strategy_results[0].strategy_name);
        }
        setProgress('Complete');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unknown error';
        setError(msg);
        setProgress('Failed');
      } finally {
        setLoading(false);
      }
    },
    [config, uploadedFile]
  );

  return (
    <BacktestContext.Provider
      value={{
        results,
        loading,
        progress,
        error,
        config,
        datasets,
        selectedStrategy,
        uploadedFile,
        setUploadedFile,
        updateConfig,
        setSelectedStrategy,
        runBacktest,
      }}
    >
      {children}
    </BacktestContext.Provider>
  );
}

export function useBacktest() {
  const ctx = useContext(BacktestContext);
  if (!ctx) {
    throw new Error('useBacktest must be used inside BacktestProvider');
  }
  return ctx;
}

