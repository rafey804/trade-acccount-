"""
Strategy 5: HTF Liquidity Sweep Reversal
- 4H / Daily key level (PDH/PDL, PWH/PWL) wick rejection
- 1H Market Structure Shift
- 15m OTE (0.618-0.786 Fib retracement) + FVG entry
- Swing TP at 1:4 R:R with Breakeven move at 1:1.5 R:R
"""

from __future__ import annotations

from typing import Any, Dict, List

import numpy as np
import pandas as pd

from .base import BaseStrategy, PKT


class Strategy_5_HTF_Liquidity_Sweep_Reversal(BaseStrategy):
    name = "Strategy_5_HTF_Liquidity_Sweep_Reversal"

    def generate_signals(
        self,
        data: Dict[str, pd.DataFrame],
        daily_levels: pd.DataFrame | Dict[str, Any],
    ) -> List[Dict[str, Any]]:
        df_15m = data.get("15m")
        df_1h = data.get("1h")
        if df_15m is None or df_15m.empty or df_1h is None or df_1h.empty:
            return []

        df_15m = df_15m.copy()
        df_15m["atr"] = self.compute_atr(df_15m, 14)

        levels_df = daily_levels if isinstance(daily_levels, pd.DataFrame) else pd.DataFrame()
        if levels_df.empty:
            return []
        levels_by_date = {idx.date(): row for idx, row in levels_df.iterrows()}

        signals: List[Dict[str, Any]] = []
        last_signal_ts: pd.Timestamp | None = None

        for i in range(24, len(df_15m) - 2):
            ts = df_15m.index[i]
            if last_signal_ts is not None and (ts - last_signal_ts) < pd.Timedelta(hours=6):
                continue

            pkt_ts = ts.tz_convert(PKT) if ts.tzinfo else ts.tz_localize(PKT)
            hour = pkt_ts.hour
            session = "London" if 12 <= hour < 17 else ("New York" if 17 <= hour < 22 else "Asian")

            lvl = levels_by_date.get(pkt_ts.date())
            if lvl is None:
                continue

            pdh = lvl.get("PDH", np.nan)
            pdl = lvl.get("PDL", np.nan)
            pwh = lvl.get("PWH", np.nan)
            pwl = lvl.get("PWL", np.nan)
            asian_regime = str(lvl.get("today_asian_regime", lvl.get("asian_regime", "Tight Range")))

            # Strictly closed 1H bars prior to ts
            prior_h1 = df_1h.loc[:ts].iloc[:-1]
            if len(prior_h1) < 6:
                continue

            h1_last = prior_h1.iloc[-1]
            h1_prev_low = float(prior_h1["low"].iloc[-5:-1].min())
            h1_prev_high = float(prior_h1["high"].iloc[-5:-1].max())

            window_15 = df_15m.iloc[i - 16 : i + 1]
            swing_low = float(window_15["low"].min())
            swing_high = float(window_15["high"].max())
            c_curr = df_15m.iloc[i]
            atr = float(c_curr["atr"]) if not np.isnan(c_curr["atr"]) else 1.5

            # Bullish HTF sweep (PDL or PWL wick rejection + 1H MSS + 15m OTE 0.618-0.786)
            low_targets = [x for x in (pdl, pwl) if pd.notna(x)]
            if low_targets:
                key_low = min(low_targets)
                swept = float(window_15["low"].min()) < key_low and h1_last["close"] > key_low
                h1_mss_bull = h1_last["close"] > h1_prev_high
                if swept and h1_mss_bull and swing_high > swing_low:
                    ote_top = swing_high - 0.618 * (swing_high - swing_low)
                    ote_bot = swing_high - 0.786 * (swing_high - swing_low)
                    if ote_bot <= c_curr["close"] <= ote_top or c_curr["low"] <= ote_top:
                        entry = float(c_curr["close"])
                        sl = swing_low - max(0.5, atr * 0.3)
                        risk = abs(entry - sl)
                        if risk > 0.3:
                            tp = entry + risk * 4.0
                            signals.append(
                                {
                                    "entry_time": ts,
                                    "exit_time": None,
                                    "direction": "Long",
                                    "entry_price": entry,
                                    "stop_loss": sl,
                                    "take_profit": tp,
                                    "be_trigger_r": 1.5,
                                    "session": session,
                                    "asian_regime": asian_regime,
                                    "strategy_name": self.name,
                                }
                            )
                            last_signal_ts = ts
                            continue

            # Bearish HTF sweep (PDH or PWH wick rejection + 1H MSS + 15m OTE)
            high_targets = [x for x in (pdh, pwh) if pd.notna(x)]
            if high_targets:
                key_high = max(high_targets)
                swept = float(window_15["high"].max()) > key_high and h1_last["close"] < key_high
                h1_mss_bear = h1_last["close"] < h1_prev_low
                if swept and h1_mss_bear and swing_high > swing_low:
                    ote_bot = swing_low + 0.618 * (swing_high - swing_low)
                    ote_top = swing_low + 0.786 * (swing_high - swing_low)
                    if ote_bot <= c_curr["close"] <= ote_top or c_curr["high"] >= ote_bot:
                        entry = float(c_curr["close"])
                        sl = swing_high + max(0.5, atr * 0.3)
                        risk = abs(sl - entry)
                        if risk > 0.3:
                            tp = entry - risk * 4.0
                            signals.append(
                                {
                                    "entry_time": ts,
                                    "exit_time": None,
                                    "direction": "Short",
                                    "entry_price": entry,
                                    "stop_loss": sl,
                                    "take_profit": tp,
                                    "be_trigger_r": 1.5,
                                    "session": session,
                                    "asian_regime": asian_regime,
                                    "strategy_name": self.name,
                                }
                            )
                            last_signal_ts = ts

        return signals

