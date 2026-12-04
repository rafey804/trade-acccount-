// =============================================================================
// Multi-Strategy Quantitative Backtesting Lab — TypeScript Definitions
// =============================================================================

export interface EquityPoint {
  timestamp: string;
  equity: number;
  drawdown: number;
}

export interface TradeRecord {
  entry_time: string;
  exit_time: string;
  direction: 'Long' | 'Short';
  entry_price: number;
  stop_loss: number;
  take_profit: number;
  exit_price: number;
  exit_reason: 'TP' | 'SL' | 'BE';
  lots?: number;
  r_multiple: number;
  net_pnl: number;
  session: string;
  asian_regime: string;
  strategy_name: string;
}

export interface StrategyResult {
  strategy_name: string;
  rank: number;
  total_trades: number;
  wins: number;
  losses: number;
  win_rate: number;
  profit_factor: number;
  net_profit: number;
  net_return_pct: number;
  max_drawdown_pct: number;
  max_drawdown_usd: number;
  max_consecutive_losses: number;
  avg_rr: number;
  expectancy_r: number;
  sharpe_ratio: number;
  prop_firm_passed: boolean;
  daily_limit_breached?: boolean;
  static_dd_breached?: boolean;
  prop_firm_score: number;
  in_sample_win_rate: number;
  out_of_sample_win_rate: number;
  in_sample_profit_factor: number;
  out_of_sample_profit_factor: number;
  equity_curve: EquityPoint[];
  trades: TradeRecord[];
}

export interface SessionBreakdown {
  session: string;
  trades: number;
  wins: number;
  win_rate: number;
  net_pnl: number;
}

export interface MonthlyReturn {
  month: string;
  pnl: number;
  trades: number;
  win_rate: number;
}

export interface AsianRegimeBreakdown {
  regime: string;
  trades: number;
  wins: number;
  win_rate: number;
  net_pnl: number;
}

export interface BacktestConfig {
  symbol: string;
  risk_per_trade: number;
  starting_balance: number;
  max_drawdown_pct: number;
  daily_loss_limit_pct: number;
  spread: number;
  commission: number;
  dataset_name?: string;
}

export interface BacktestResults {
  symbol: string;
  dataset_candles: number;
  config: BacktestConfig;
  strategy_results: StrategyResult[];
  best_strategy: {
    name: string;
    reasons: string[];
  };
  session_breakdown: SessionBreakdown[];
  monthly_returns: MonthlyReturn[];
  asian_regime_breakdown: AsianRegimeBreakdown[];
}

