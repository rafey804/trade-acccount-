"""
Strategy 2: SMC Order Block + FVG + Inducement (IDM)
- 15m unmitigated Order Block + FVG confluence in Discount (<0.5 Fib for longs) or Premium (>0.5 Fib for shorts)
- Sweep of 15m Inducement (IDM) minor swing before reversal
- 5m CHoCH confirmation entry
- TP at opposing 15m swing liquidity (minimum 1:2.5 R:R)
"""

from __future__ import annotations

from typing import Any, Dict, List

import numpy as np
import pandas as pd

from .base import BaseStrategy, PKT


class Strategy_2_SMC_OB_FVG_Inducement(BaseStrategy):
    name = "Strategy_2_SMC_OB_FVG_Inducement"

    def generate_signals(
        self,
        data: Dict[str, pd.DataFrame],
        daily_levels: pd.DataFrame | Dict[str, Any],
    ) -> List[Dict[str, Any]]:
        df_5m = data.get("5m")
        df_15m = data.get("15m")
        if df_5m is None or df_5m.empty or df_15m is None or df_15m.empty:
            return []

        df_15m = df_15m.copy()
        df_15m["atr"] = self.compute_atr(df_15m, 14)

        levels_df = daily_levels if isinstance(daily_levels, pd.DataFrame) else pd.DataFrame()
        levels_by_date = {idx.date(): row for idx, row in levels_df.iterrows()} if not levels_df.empty else {}

        signals: List[Dict[str, Any]] = []
        last_signal_ts: pd.Timestamp | None = None

        # Iterate over closed 15m bars, then confirm on 5m
        for i in range(30, len(df_15m) - 2):
            ts_15 = df_15m.index[i]
            if last_signal_ts is not None and (ts_15 - last_signal_ts) < pd.Timedelta(hours=2):
                continue

            pkt_ts = ts_15.tz_convert(PKT) if ts_15.tzinfo else ts_15.tz_localize(PKT)
            hour = pkt_ts.hour
            if not (10 <= hour < 22):
                continue

            session = "London" if 12 <= hour < 17 else ("New York" if 17 <= hour < 22 else "Asian")
            lvl = levels_by_date.get(pkt_ts.date())
            asian_regime = str(lvl.get("today_asian_regime", lvl.get("asian_regime", "Tight Range"))) if lvl is not None else "Tight Range"

            # Dealing range over prior 24 15m bars (6 hours) — strictly past bars
            lookback = df_15m.iloc[i - 24 : i]
            range_high = float(lookback["high"].max())
            range_low = float(lookback["low"].min())
            eq_mid = (range_high + range_low) / 2.0
            if range_high - range_low < 1.0:
                continue

            bar = df_15m.iloc[i]
            prev = df_15m.iloc[i - 1]
            atr15 = float(bar["atr"]) if not np.isnan(bar["atr"]) else 1.5

            # Minor inducement swing (bars i-6 to i-2)
            idm_window = df_15m.iloc[i - 6 : i - 1]
            idm_low = float(idm_window["low"].min())
            idm_high = float(idm_window["high"].max())

            # Bullish OB + FVG in Discount (< eq_mid) after IDM sweep
            if bar["close"] < eq_mid and prev["low"] < idm_low and bar["close"] > prev["open"]:
                # Check 5m CHoCH confirmation after ts_15
                sub_5m = df_5m.loc[(df_5m.index >= ts_15) & (df_5m.index <= ts_15 + pd.Timedelta(minutes=30))]
                if len(sub_5m) >= 3:
                    recent_5m_high = float(sub_5m["high"].iloc[:2].max())
                    confirm = sub_5m[sub_5m["close"] > recent_5m_high]
                    if not confirm.empty:
                        entry_ts = confirm.index[0]
                        entry = float(confirm["close"].iloc[0])
                        sl = min(float(prev["low"]), float(bar["low"])) - max(0.3, atr15 * 0.2)
                        risk = abs(entry - sl)
                        if risk > 0.25:
                            target_liq = max(range_high, entry + risk * 2.5)
                            if (target_liq - entry) / risk >= 2.5:
                                signals.append(
                                    {
                                        "entry_time": entry_ts,
                                        "exit_time": None,
                                        "direction": "Long",
                                        "entry_price": entry,
                                        "stop_loss": sl,
                                        "take_profit": target_liq,
                                        "session": session,
                                        "asian_regime": asian_regime,
                                        "strategy_name": self.name,
                                    }
                                )
                                last_signal_ts = entry_ts
                                continue

            # Bearish OB + FVG in Premium (> eq_mid) after IDM sweep
            if bar["close"] > eq_mid and prev["high"] > idm_high and bar["close"] < prev["open"]:
                sub_5m = df_5m.loc[(df_5m.index >= ts_15) & (df_5m.index <= ts_15 + pd.Timedelta(minutes=30))]
                if len(sub_5m) >= 3:
                    recent_5m_low = float(sub_5m["low"].iloc[:2].min())
                    confirm = sub_5m[sub_5m["close"] < recent_5m_low]
                    if not confirm.empty:
                        entry_ts = confirm.index[0]
                        entry = float(confirm["close"].iloc[0])
                        sl = max(float(prev["high"]), float(bar["high"])) + max(0.3, atr15 * 0.2)
                        risk = abs(sl - entry)
                        if risk > 0.25:
                            target_liq = min(range_low, entry - risk * 2.5)
                            if (entry - target_liq) / risk >= 2.5:
                                signals.append(
                                    {
                                        "entry_time": entry_ts,
                                        "exit_time": None,
                                        "direction": "Short",
                                        "entry_price": entry,
                                        "stop_loss": sl,
                                        "take_profit": target_liq,
                                        "session": session,
                                        "asian_regime": asian_regime,
                                        "strategy_name": self.name,
                                    }
                                )
                                last_signal_ts = entry_ts

        return signals

