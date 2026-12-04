"""
BacktestRunner — Orchestrates DataLoader, all 5 SMC/ICT strategies,
BacktestEngine prop-firm simulation, composite ranking, and breakdowns.
"""

from __future__ import annotations

import json
from collections import defaultdict
from pathlib import Path
from typing import Any, Dict, List, Optional, Union

import numpy as np
import pandas as pd

from .data_loader import DataLoader, PKT
from .engine import BacktestEngine
from .strategies import ALL_STRATEGIES


class BacktestRunner:
    """Runs all 5 institutional SMC/ICT strategies and ranks them."""

    RESULTS_CACHE_PATH = Path(__file__).resolve().parent.parent / "data" / "last_backtest_results.json"

    def __init__(self) -> None:
        self.loader = DataLoader()

    @staticmethod
    def _enrich_today_asian_levels(df_1m: pd.DataFrame, daily_levels: pd.DataFrame) -> pd.DataFrame:
        """
        Compute same-day Asian session (05:00-12:00 PKT) High/Low & Regime.
        Strategies only consume these from 12:00 PKT onward (after Asian close),
        preserving strict anti-lookahead guarantees.
        """
        out = daily_levels.copy()
        pkt = df_1m.copy()
        pkt.index = pkt.index.tz_convert(PKT)
        asian_mask = (pkt.index.hour >= 5) & (pkt.index.hour < 12)
        asian_bars = pkt.loc[asian_mask]
        if asian_bars.empty:
            return out

        today_asian = asian_bars.resample("1D").agg({"high": "max", "low": "min"}).dropna()
        out["today_asian_high"] = today_asian["high"].reindex(out.index)
        out["today_asian_low"] = today_asian["low"].reindex(out.index)

        adr = out["ADR_14"].replace(0, np.nan).ffill().fillna(25.0)
        today_range = (out["today_asian_high"] - out["today_asian_low"]).abs()
        ratio = today_range / adr
        out["today_asian_regime"] = np.where(ratio < 0.35, "Tight Range", "One-Way Trend")
        return out

    @staticmethod
    def _compute_breakdowns(strategy_results: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Aggregate session, monthly, and Asian regime breakdowns across all strategies."""
        session_acc: Dict[str, Dict[str, Any]] = defaultdict(lambda: {"trades": 0, "wins": 0, "net_pnl": 0.0})
        monthly_acc: Dict[str, Dict[str, Any]] = defaultdict(lambda: {"trades": 0, "wins": 0, "pnl": 0.0})
        regime_acc: Dict[str, Dict[str, Any]] = defaultdict(lambda: {"trades": 0, "wins": 0, "net_pnl": 0.0})

        for strat in strategy_results:
            for t in strat.get("trades", []):
                pnl = float(t["net_pnl"])
                is_win = 1 if pnl > 0 else 0

                sess = t.get("session", "Unknown")
                session_acc[sess]["trades"] += 1
                session_acc[sess]["wins"] += is_win
                session_acc[sess]["net_pnl"] += pnl

                month = str(t["entry_time"])[:7]  # YYYY-MM
                monthly_acc[month]["trades"] += 1
                monthly_acc[month]["wins"] += is_win
                monthly_acc[month]["pnl"] += pnl

                regime = t.get("asian_regime", "Tight Range")
                regime_acc[regime]["trades"] += 1
                regime_acc[regime]["wins"] += is_win
                regime_acc[regime]["net_pnl"] += pnl

        session_breakdown = [
            {
                "session": k,
                "trades": v["trades"],
                "wins": v["wins"],
                "win_rate": round((v["wins"] / v["trades"]) * 100.0, 2) if v["trades"] > 0 else 0.0,
                "net_pnl": round(v["net_pnl"], 2),
            }
            for k, v in session_acc.items()
        ]

        monthly_returns = [
            {
                "month": k,
                "pnl": round(v["pnl"], 2),
                "trades": v["trades"],
                "win_rate": round((v["wins"] / v["trades"]) * 100.0, 2) if v["trades"] > 0 else 0.0,
            }
            for k, v in sorted(monthly_acc.items())
        ]

        asian_regime_breakdown = [
            {
                "regime": k,
                "trades": v["trades"],
                "wins": v["wins"],
                "win_rate": round((v["wins"] / v["trades"]) * 100.0, 2) if v["trades"] > 0 else 0.0,
                "net_pnl": round(v["net_pnl"], 2),
            }
            for k, v in regime_acc.items()
        ]

        return {
            "session_breakdown": session_breakdown,
            "monthly_returns": monthly_returns,
            "asian_regime_breakdown": asian_regime_breakdown,
        }

    def run(
        self,
        csv_path: Union[str, Path],
        config: Optional[Dict[str, Any]] = None,
        save_cache: bool = True,
    ) -> Dict[str, Any]:
        """Run all 5 strategies on the dataset and return full analytics JSON."""
        cfg = config or {}
        symbol = cfg.get("symbol", "XAUUSD")
        starting_balance = float(cfg.get("starting_balance", 100000.0))
        risk_per_trade = float(cfg.get("risk_per_trade", 0.005))
        max_drawdown_pct = float(cfg.get("max_drawdown_pct", 0.03))
        daily_loss_limit_pct = float(cfg.get("daily_loss_limit_pct", 0.03))
        spread = float(cfg.get("spread", 0.25))
        commission = float(cfg.get("commission", 7.0))
        slippage = float(cfg.get("slippage", 0.05))
        contract_size = 1.0 if "BTC" in symbol.upper() or "US100" in symbol.upper() else 100.0

        df_1m = self.loader.load_csv(csv_path, timezone="PKT")
        timeframes = self.loader.get_all_timeframes(df_1m)
        daily_levels = self.loader.compute_daily_levels(df_1m)
        daily_levels = self.loader.classify_asian_regime(daily_levels)
        daily_levels = self._enrich_today_asian_levels(df_1m, daily_levels)

        engine = BacktestEngine(
            starting_balance=starting_balance,
            risk_per_trade=risk_per_trade,
            spread=spread,
            commission=commission,
            slippage=slippage,
            max_drawdown_pct=max_drawdown_pct,
            daily_loss_limit_pct=daily_loss_limit_pct,
            contract_size=contract_size,
        )

        strategy_results: List[Dict[str, Any]] = []
        for strat_cls in ALL_STRATEGIES:
            strategy = strat_cls()
            signals = strategy.generate_signals(timeframes, daily_levels)
            res = engine.run_strategy(strategy.name, signals, df_1m)
            strategy_results.append(res)

        # Rank by Prop-Firm Readiness Score (descending)
        strategy_results.sort(key=lambda r: r["prop_firm_score"], reverse=True)
        for idx, res in enumerate(strategy_results, start=1):
            res["rank"] = idx

        best = strategy_results[0] if strategy_results else None
        reasons: List[str] = []
        if best:
            reasons.append(f"Highest Prop-Firm Readiness Score ({best['prop_firm_score']}/100)")
            reasons.append(
                f"{'PASSED' if best['prop_firm_passed'] else 'BREACHED'} {max_drawdown_pct * 100:.1f}% static & daily drawdown rules (Max DD: {best['max_drawdown_pct']}%)"
            )
            reasons.append(
                f"Profit Factor {best['profit_factor']} | Win Rate {best['win_rate']}% (IS: {best['in_sample_win_rate']}% vs OOS: {best['out_of_sample_win_rate']}%)"
            )

        breakdowns = self._compute_breakdowns(strategy_results)

        output = {
            "symbol": symbol,
            "dataset_candles": int(len(df_1m)),
            "config": {
                "symbol": symbol,
                "starting_balance": starting_balance,
                "risk_per_trade": risk_per_trade,
                "max_drawdown_pct": max_drawdown_pct,
                "daily_loss_limit_pct": daily_loss_limit_pct,
                "spread": spread,
                "commission": commission,
            },
            "strategy_results": strategy_results,
            "best_strategy": {
                "name": best["strategy_name"] if best else "None",
                "reasons": reasons,
            },
            "session_breakdown": breakdowns["session_breakdown"],
            "monthly_returns": breakdowns["monthly_returns"],
            "asian_regime_breakdown": breakdowns["asian_regime_breakdown"],
        }

        if save_cache:
            self.RESULTS_CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
            with open(self.RESULTS_CACHE_PATH, "w", encoding="utf-8") as f:
                json.dump(output, f, default=str)

        return output

