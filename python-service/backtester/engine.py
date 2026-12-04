"""
Realistic Prop-Firm Execution & Risk Simulator.

Simulates Phoenix Perpetuals / The5ers / FundingPips prop-firm rules:
- Configurable Starting Balance, Risk Per Trade, Spread, Commission, Slippage
- Static Max Drawdown & Daily Loss Limit (resetting at 00:00 America/New_York = 10:00 AM PKT)
- Intra-bar floating equity check (Low for longs, High for shorts)
- Breakeven stop management (e.g. move SL to entry at 1:1.5 R)
- Automatic In-Sample (first 70%) vs Out-of-Sample (last 30%) validation
- Composite Prop-Firm Readiness Score (0-100)
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd


NY_TZ = "America/New_York"


@dataclass
class SimulationConfig:
    starting_balance: float = 100000.0
    risk_per_trade: float = 0.005  # 0.5%
    spread: float = 0.25           # $0.25 on Gold
    commission: float = 7.0        # $7 per lot round-trip
    slippage: float = 0.05
    max_drawdown_pct: float = 0.03
    daily_loss_limit_pct: float = 0.03
    contract_size: float = 100.0   # 1 standard lot XAUUSD = 100 oz


class BacktestEngine:
    """Event-driven prop-firm trade simulator with intra-bar drawdown tracking."""

    def __init__(
        self,
        starting_balance: float = 100000.0,
        risk_per_trade: float = 0.005,
        spread: float = 0.25,
        commission: float = 7.0,
        slippage: float = 0.05,
        max_drawdown_pct: float = 0.03,
        daily_loss_limit_pct: float = 0.03,
        contract_size: float = 100.0,
    ) -> None:
        self.starting_balance = float(starting_balance)
        self.risk_per_trade = float(risk_per_trade)
        self.spread = float(spread)
        self.commission = float(commission)
        self.slippage = float(slippage)
        self.max_drawdown_pct = float(max_drawdown_pct)
        self.daily_loss_limit_pct = float(daily_loss_limit_pct)
        self.contract_size = float(contract_size)

    @staticmethod
    def _ny_trading_day(ts: pd.Timestamp) -> str:
        """Daily Loss Limit resets at 00:00 America/New_York (10:00 AM PKT)."""
        if ts.tzinfo is None:
            ts = ts.tz_localize("Asia/Karachi")
        return ts.tz_convert(NY_TZ).strftime("%Y-%m-%d")

    def _simulate_single_trade(
        self,
        signal: Dict[str, Any],
        df_1m: pd.DataFrame,
        equity: float,
    ) -> Optional[Dict[str, Any]]:
        """Simulate a single signal bar-by-bar on 1m data for exact intra-bar DD & BE."""
        entry_time = pd.Timestamp(signal["entry_time"])
        direction = signal["direction"]
        raw_entry = float(signal["entry_price"])
        sl = float(signal["stop_loss"])
        tp = float(signal["take_profit"])
        be_trigger_r = signal.get("be_trigger_r", None)
        partial_tp_r = signal.get("partial_tp_r", None)
        partial_pct = float(signal.get("partial_pct", 0.5))

        risk_dist = abs(raw_entry - sl)
        if risk_dist <= 1e-6:
            return None

        # Apply entry spread + slippage
        half_spread = self.spread / 2.0
        if direction == "Long":
            entry_price = raw_entry + half_spread + self.slippage
        else:
            entry_price = raw_entry - half_spread - self.slippage

        risk_usd = equity * self.risk_per_trade
        # Position sizing: lots = risk_usd / (risk_dist * contract_size)
        lots = max(0.01, round(risk_usd / (risk_dist * self.contract_size), 2))
        comm_cost = lots * self.commission

        # Slice 1m bars from entry_time forward (max 48h holding window)
        max_end = entry_time + pd.Timedelta(hours=48)
        if "exit_time" in signal and signal["exit_time"] is not None:
            max_end = max(max_end, pd.Timestamp(signal["exit_time"]))

        bars = df_1m.loc[(df_1m.index > entry_time) & (df_1m.index <= max_end)]
        if bars.empty:
            return None

        current_sl = sl
        moved_to_be = False
        partial_booked = False
        realized_partial_pnl = 0.0
        remaining_pct = 1.0
        worst_floating_pnl = 0.0
        exit_price = None
        exit_time = None
        exit_reason = "SL"

        for ts, bar in bars.iterrows():
            bar_low = float(bar["low"])
            bar_high = float(bar["high"])

            if direction == "Long":
                # Intra-bar floating drawdown uses Low
                floating_pnl = realized_partial_pnl + (bar_low - entry_price) * (lots * remaining_pct) * self.contract_size - comm_cost
                worst_floating_pnl = min(worst_floating_pnl, floating_pnl)

                # Check SL first (conservative)
                if bar_low <= current_sl:
                    exit_price = current_sl - self.slippage
                    exit_time = ts
                    exit_reason = "BE" if moved_to_be else "SL"
                    break

                # Check Partial TP (e.g., 50% at 1:2 R:R)
                if partial_tp_r is not None and not partial_booked:
                    p_level = entry_price + risk_dist * float(partial_tp_r)
                    if bar_high >= p_level:
                        realized_partial_pnl += (p_level - half_spread - entry_price) * (lots * partial_pct) * self.contract_size
                        remaining_pct = max(0.0, 1.0 - partial_pct)
                        partial_booked = True

                # Check Breakeven trigger
                if be_trigger_r is not None and not moved_to_be:
                    be_level = entry_price + risk_dist * float(be_trigger_r)
                    if bar_high >= be_level:
                        current_sl = entry_price
                        moved_to_be = True

                # Check TP
                if bar_high >= tp:
                    exit_price = tp - half_spread
                    exit_time = ts
                    exit_reason = "TP"
                    break
            else:
                # Short: intra-bar floating drawdown uses High
                floating_pnl = realized_partial_pnl + (entry_price - bar_high) * (lots * remaining_pct) * self.contract_size - comm_cost
                worst_floating_pnl = min(worst_floating_pnl, floating_pnl)

                if bar_high >= current_sl:
                    exit_price = current_sl + self.slippage
                    exit_time = ts
                    exit_reason = "BE" if moved_to_be else "SL"
                    break

                if partial_tp_r is not None and not partial_booked:
                    p_level = entry_price - risk_dist * float(partial_tp_r)
                    if bar_low <= p_level:
                        realized_partial_pnl += (entry_price - (p_level + half_spread)) * (lots * partial_pct) * self.contract_size
                        remaining_pct = max(0.0, 1.0 - partial_pct)
                        partial_booked = True

                if be_trigger_r is not None and not moved_to_be:
                    be_level = entry_price - risk_dist * float(be_trigger_r)
                    if bar_low <= be_level:
                        current_sl = entry_price
                        moved_to_be = True

                if bar_low <= tp:
                    exit_price = tp + half_spread
                    exit_time = ts
                    exit_reason = "TP"
                    break

        # Close at end of window if neither SL nor TP hit
        if exit_price is None:
            last_bar = bars.iloc[-1]
            exit_time = bars.index[-1]
            exit_price = float(last_bar["close"])
            exit_reason = "BE" if abs(exit_price - entry_price) < risk_dist * 0.1 else (
                "TP" if ((direction == "Long" and exit_price > entry_price) or (direction == "Short" and exit_price < entry_price)) else "SL"
            )

        if direction == "Long":
            gross_pnl = realized_partial_pnl + (exit_price - entry_price) * (lots * remaining_pct) * self.contract_size
        else:
            gross_pnl = realized_partial_pnl + (entry_price - exit_price) * (lots * remaining_pct) * self.contract_size

        net_pnl = round(gross_pnl - comm_cost, 2)
        r_multiple = round(net_pnl / risk_usd, 2) if risk_usd > 0 else 0.0

        return {
            "entry_time": entry_time.isoformat(),
            "exit_time": pd.Timestamp(exit_time).isoformat(),
            "direction": direction,
            "entry_price": round(entry_price, 2),
            "stop_loss": round(sl, 2),
            "take_profit": round(tp, 2),
            "exit_price": round(exit_price, 2),
            "exit_reason": exit_reason,
            "lots": lots,
            "r_multiple": r_multiple,
            "net_pnl": net_pnl,
            "worst_floating_pnl": round(worst_floating_pnl, 2),
            "session": signal.get("session", "Unknown"),
            "asian_regime": signal.get("asian_regime", "Unknown"),
            "strategy_name": signal.get("strategy_name", "Strategy"),
        }

    @staticmethod
    def _compute_subset_metrics(trades: List[Dict[str, Any]]) -> Dict[str, Any]:
        if not trades:
            return {
                "total_trades": 0,
                "wins": 0,
                "losses": 0,
                "win_rate": 0.0,
                "profit_factor": 0.0,
                "net_profit": 0.0,
                "expectancy_r": 0.0,
                "avg_rr": 0.0,
            }

        pnls = np.array([t["net_pnl"] for t in trades], dtype=float)
        rs = np.array([t["r_multiple"] for t in trades], dtype=float)
        wins = int(np.sum(pnls > 0))
        losses = int(np.sum(pnls < 0))
        total = len(trades)

        gross_profit = float(np.sum(pnls[pnls > 0]))
        gross_loss = float(abs(np.sum(pnls[pnls < 0])))
        profit_factor = round(gross_profit / gross_loss, 2) if gross_loss > 0 else (99.0 if gross_profit > 0 else 0.0)
        win_rate = round((wins / total) * 100.0, 2) if total > 0 else 0.0
        expectancy_r = round(float(np.mean(rs)), 2)

        win_rs = rs[rs > 0]
        avg_rr = round(float(np.mean(win_rs)), 2) if len(win_rs) > 0 else 0.0

        return {
            "total_trades": total,
            "wins": wins,
            "losses": losses,
            "win_rate": win_rate,
            "profit_factor": min(profit_factor, 99.0),
            "net_profit": round(float(np.sum(pnls)), 2),
            "expectancy_r": expectancy_r,
            "avg_rr": avg_rr,
        }

    def run_strategy(
        self,
        strategy_name: str,
        signals: List[Dict[str, Any]],
        df_1m: pd.DataFrame,
    ) -> Dict[str, Any]:
        """Run full prop-firm simulation for a list of chronological signals."""
        sorted_signals = sorted(signals, key=lambda s: pd.Timestamp(s["entry_time"]))

        equity = self.starting_balance
        max_static_dd_limit = self.starting_balance * (1.0 - self.max_drawdown_pct)
        daily_loss_limit_usd = self.starting_balance * self.daily_loss_limit_pct

        min_equity = equity
        peak_equity = equity
        max_dd_usd = 0.0
        max_dd_pct = 0.0
        static_breached = False
        daily_breached = False

        current_ny_day: Optional[str] = None
        day_start_equity = equity

        trades: List[Dict[str, Any]] = []
        equity_curve: List[Dict[str, Any]] = [
            {
                "timestamp": df_1m.index[0].isoformat() if not df_1m.empty else "",
                "equity": round(equity, 2),
                "drawdown": 0.0,
            }
        ]

        last_exit_time: Optional[pd.Timestamp] = None

        for sig in sorted_signals:
            entry_ts = pd.Timestamp(sig["entry_time"])
            # Prevent overlapping trades for clean single-position accounting
            if last_exit_time is not None and entry_ts <= last_exit_time:
                continue

            ny_day = self._ny_trading_day(entry_ts)
            if ny_day != current_ny_day:
                current_ny_day = ny_day
                day_start_equity = equity

            trade = self._simulate_single_trade(sig, df_1m, equity)
            if trade is None:
                continue

            # Check intra-bar floating equity against Static Max DD & Daily Loss Limit
            floating_equity = equity + trade["worst_floating_pnl"]
            if floating_equity < max_static_dd_limit:
                static_breached = True
            if (day_start_equity - floating_equity) > daily_loss_limit_usd:
                daily_breached = True

            equity = round(equity + trade["net_pnl"], 2)
            last_exit_time = pd.Timestamp(trade["exit_time"])

            peak_equity = max(peak_equity, equity)
            min_equity = min(min_equity, floating_equity, equity)

            dd_from_start = max(0.0, self.starting_balance - min(equity, floating_equity))
            dd_from_peak = max(0.0, peak_equity - min(equity, floating_equity))
            effective_dd_usd = max(dd_from_start, dd_from_peak)
            if effective_dd_usd > max_dd_usd:
                max_dd_usd = effective_dd_usd
                max_dd_pct = round((max_dd_usd / self.starting_balance) * 100.0, 2)

            if equity < max_static_dd_limit:
                static_breached = True
            if (day_start_equity - equity) > daily_loss_limit_usd:
                daily_breached = True

            trades.append(trade)
            equity_curve.append(
                {
                    "timestamp": trade["exit_time"],
                    "equity": equity,
                    "drawdown": round(((peak_equity - equity) / peak_equity) * 100.0, 2) if peak_equity > 0 else 0.0,
                }
            )

        # Overall metrics
        overall = self._compute_subset_metrics(trades)
        net_profit = round(equity - self.starting_balance, 2)
        net_return_pct = round((net_profit / self.starting_balance) * 100.0, 2)

        # Max consecutive losses
        max_consec_losses = 0
        streak = 0
        for t in trades:
            if t["net_pnl"] < 0:
                streak += 1
                max_consec_losses = max(max_consec_losses, streak)
            else:
                streak = 0

        # Sharpe ratio (annualized from trade R-multiples)
        rs = np.array([t["r_multiple"] for t in trades], dtype=float)
        if len(rs) > 1 and np.std(rs) > 1e-9:
            sharpe_ratio = round(float((np.mean(rs) / np.std(rs)) * np.sqrt(min(len(rs), 252))), 2)
        else:
            sharpe_ratio = 0.0

        # In-Sample (first 70%) vs Out-of-Sample (last 30%)
        split_idx = int(len(trades) * 0.70)
        is_trades = trades[:split_idx] if split_idx > 0 else trades
        oos_trades = trades[split_idx:] if split_idx < len(trades) else []
        is_metrics = self._compute_subset_metrics(is_trades)
        oos_metrics = self._compute_subset_metrics(oos_trades)

        prop_firm_passed = (not static_breached) and (not daily_breached) and (max_dd_pct <= self.max_drawdown_pct * 100.0)

        result = {
            "strategy_name": strategy_name,
            "rank": 0,
            "total_trades": overall["total_trades"],
            "wins": overall["wins"],
            "losses": overall["losses"],
            "win_rate": overall["win_rate"],
            "profit_factor": overall["profit_factor"],
            "net_profit": net_profit,
            "net_return_pct": net_return_pct,
            "max_drawdown_pct": max_dd_pct,
            "max_drawdown_usd": round(max_dd_usd, 2),
            "max_consecutive_losses": max_consec_losses,
            "avg_rr": overall["avg_rr"],
            "expectancy_r": overall["expectancy_r"],
            "sharpe_ratio": sharpe_ratio,
            "prop_firm_passed": bool(prop_firm_passed),
            "daily_limit_breached": bool(daily_breached),
            "static_dd_breached": bool(static_breached),
            "in_sample_win_rate": is_metrics["win_rate"],
            "out_of_sample_win_rate": oos_metrics["win_rate"],
            "in_sample_profit_factor": is_metrics["profit_factor"],
            "out_of_sample_profit_factor": oos_metrics["profit_factor"],
            "equity_curve": equity_curve,
            "trades": trades,
        }
        result["prop_firm_score"] = self.compute_prop_firm_score(result)
        return result

    @staticmethod
    def compute_prop_firm_score(metrics: Dict[str, Any]) -> float:
        """
        Weighted 0-100 Prop-Firm Readiness Score:
        Net Return (15%), Profit Factor (20%), Win Rate (15%), Expectancy (15%),
        Sharpe (10%), Max DD (15%), Max Consec Losses (5%), OOS Stability (5%).
        """
        if metrics["total_trades"] == 0:
            return 0.0

        ret_score = min(max(metrics["net_return_pct"] / 15.0, 0.0), 1.0) * 15.0
        pf_score = min(max((metrics["profit_factor"] - 0.5) / 2.0, 0.0), 1.0) * 20.0
        wr_score = min(max(metrics["win_rate"] / 65.0, 0.0), 1.0) * 15.0
        exp_score = min(max((metrics["expectancy_r"] + 0.2) / 1.2, 0.0), 1.0) * 15.0
        sharpe_score = min(max(metrics["sharpe_ratio"] / 3.0, 0.0), 1.0) * 10.0

        dd_pct = metrics["max_drawdown_pct"]
        dd_score = max(0.0, 1.0 - (dd_pct / 5.0)) * 15.0

        streak = metrics["max_consecutive_losses"]
        streak_score = max(0.0, 1.0 - (streak / 10.0)) * 5.0

        is_wr = metrics["in_sample_win_rate"]
        oos_wr = metrics["out_of_sample_win_rate"]
        oos_diff = abs(is_wr - oos_wr)
        oos_score = max(0.0, 1.0 - (oos_diff / 30.0)) * 5.0 if oos_wr > 0 else 0.0

        total = ret_score + pf_score + wr_score + exp_score + sharpe_score + dd_score + streak_score + oos_score
        if not metrics["prop_firm_passed"]:
            total *= 0.65  # Penalty for breaching prop-firm drawdown rules

        return round(float(total), 1)

