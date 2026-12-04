'use client';

import React, { useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { Upload, Play, Loader2, FileSpreadsheet, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useBacktest } from './BacktestProvider';

export default function ControlBar() {
  const {
    config,
    datasets,
    loading,
    progress,
    error,
    uploadedFile,
    setUploadedFile,
    updateConfig,
    runBacktest,
  } = useBacktest();

  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      if (acceptedFiles.length > 0) {
        setUploadedFile(acceptedFiles[0]);
      }
    },
    [setUploadedFile]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'text/csv': ['.csv'] },
    multiple: false,
  });

  return (
    <div className="cyber-card mb-5">
      <div className="flex flex-col lg:flex-row gap-4 items-stretch lg:items-end justify-between">
        {/* CSV Drag & Drop + Server Dataset Selector */}
        <div className="flex-1 min-w-[260px]">
          <label className="label block mb-1.5">Historical OHLCV CSV (1m or Multi-TF)</label>
          <div className="flex flex-col sm:flex-row gap-2">
            <div
              {...getRootProps()}
              className="flex-1 flex items-center gap-2.5 px-3 py-2 rounded-xl cursor-pointer transition-colors"
              style={{
                background: isDragActive ? 'var(--cyber-cyan-dim)' : 'var(--surface-2)',
                border: `1px dashed ${isDragActive ? 'var(--cyber-cyan)' : 'var(--border-strong)'}`,
              }}
            >
              <input {...getInputProps()} />
              {uploadedFile ? (
                <>
                  <FileSpreadsheet size={16} style={{ color: 'var(--profit)' }} />
                  <span className="text-xs font-medium truncate" style={{ color: 'var(--fg)' }}>
                    {uploadedFile.name}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setUploadedFile(null);
                    }}
                    className="ml-auto text-[10px] px-1.5 py-0.5 rounded"
                    style={{ background: 'var(--loss-dim)', color: 'var(--loss)' }}
                  >
                    Clear
                  </button>
                </>
              ) : (
                <>
                  <Upload size={15} style={{ color: 'var(--cyber-cyan)' }} />
                  <span className="text-xs" style={{ color: 'var(--fg-2)' }}>
                    {isDragActive ? 'Drop CSV here...' : 'Drop 1m CSV or click to browse'}
                  </span>
                </>
              )}
            </div>

            {!uploadedFile && (
              <select
                value={config.dataset_name || 'XAUUSD_1m_sample.csv'}
                onChange={(e) => updateConfig({ dataset_name: e.target.value })}
                className="form-input sm:w-52 text-xs"
              >
                {datasets.map((ds) => (
                  <option key={ds} value={ds}>
                    {ds}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Parameters */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <div>
            <label className="label block mb-1.5">Symbol</label>
            <select
              value={config.symbol}
              onChange={(e) => {
                const sym = e.target.value;
                updateConfig({
                  symbol: sym,
                  spread: sym === 'XAUUSD' ? 0.25 : sym === 'BTCUSD' ? 12.0 : 1.5,
                });
              }}
              className="form-input text-xs"
            >
              <option value="XAUUSD">XAUUSD</option>
              <option value="BTCUSD">BTCUSD</option>
              <option value="US100">US100</option>
            </select>
          </div>

          <div>
            <label className="label block mb-1.5">Risk %</label>
            <input
              type="number"
              step="0.1"
              min="0.1"
              max="5"
              value={Number((config.risk_per_trade * 100).toFixed(2))}
              onChange={(e) =>
                updateConfig({ risk_per_trade: Math.max(0.001, (parseFloat(e.target.value) || 0.5) / 100) })
              }
              className="form-input text-xs font-mono"
            />
          </div>

          <div>
            <label className="label block mb-1.5">Max DD Limit</label>
            <select
              value={config.max_drawdown_pct}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                updateConfig({ max_drawdown_pct: val, daily_loss_limit_pct: val });
              }}
              className="form-input text-xs font-mono"
            >
              <option value={0.03}>3% (Prop)</option>
              <option value={0.05}>5% (Standard)</option>
              <option value={0.1}>10% (Relaxed)</option>
            </select>
          </div>

          <div>
            <label className="label block mb-1.5">Spread ($)</label>
            <input
              type="number"
              step="0.05"
              min="0"
              value={config.spread}
              onChange={(e) => updateConfig({ spread: parseFloat(e.target.value) || 0 })}
              className="form-input text-xs font-mono"
            />
          </div>

          <div>
            <label className="label block mb-1.5">Comm ($/lot)</label>
            <input
              type="number"
              step="0.5"
              min="0"
              value={config.commission}
              onChange={(e) => updateConfig({ commission: parseFloat(e.target.value) || 0 })}
              className="form-input text-xs font-mono"
            />
          </div>
        </div>

        {/* Run Button */}
        <button
          type="button"
          disabled={loading}
          onClick={() => runBacktest()}
          className="btn-primary h-[38px] px-5 shrink-0 whitespace-nowrap"
        >
          {loading ? (
            <>
              <Loader2 size={15} className="animate-spin" />
              Running...
            </>
          ) : (
            <>
              <Play size={15} />
              Run All 5 Strategies
            </>
          )}
        </button>
      </div>

      {/* Status / Error Bar */}
      {(loading || error || progress === 'Complete') && (
        <div className="mt-3 pt-3 flex items-center gap-2 text-xs" style={{ borderTop: '1px solid var(--border)' }}>
          {error ? (
            <span className="flex items-center gap-1.5" style={{ color: 'var(--loss)' }}>
              <AlertCircle size={14} /> {error}
            </span>
          ) : loading ? (
            <span className="flex items-center gap-1.5" style={{ color: 'var(--cyber-cyan)' }}>
              <Loader2 size={14} className="animate-spin" /> {progress}
            </span>
          ) : (
            <span className="flex items-center gap-1.5" style={{ color: 'var(--profit)' }}>
              <CheckCircle2 size={14} /> Backtest complete — all 5 strategies ranked & validated (IS 70% / OOS 30%).
            </span>
          )}
        </div>
      )}
    </div>
  );
}

