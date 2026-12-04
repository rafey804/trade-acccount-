"""
Strategy 3: Asian Range Manipulation & Regime Strategy
- Classifies Asian session (05:00-12:00 PKT) into 'Tight Range' vs 'One-Way Trend'
- Tight Range days: Fade London open (12:00-14:30 PKT) sweep of Asian High/Low after 5m MSS + FVG
- One-Way Trend days: Trade continuation pullbacks into 15m FVG
"""

from __future__ import annotations

from typing import Any, Dict, List

import numpy as np
import pandas as pd

from .base import BaseStrategy, PKT


class Strategy_3_Asian_Range_Manipulation(BaseStrategy):
    name = "Strategy_3_Asian_Range_Manipulation"

    def generate_signals(
        self,
        data: Dict[str, pd.DataFrame],
        daily_levels: pd.DataFrame | Dict[str, Any],
    ) -> List[Dict[str, Any]]:
        df_5m = data.get("5m")
        df_15m = data.get("15m")
        if df_5m is None or df_5m.empty or df_15m is None or df_15m.empty:
            return []

        df_5m = df_5m.copy()
        df_5m["atr"] = self.compute_atr(df_5m, 14)

        levels_df = daily_levels if isinstance(daily_levels, pd.DataFrame) else pd.DataFrame()
        if levels_df.empty:
            return []
        levels_by_date = {idx.date(): row for idx, row in levels_df.iterrows()}

        signals: List[Dict[str, Any]] = []
        used_dates: set = set()

        for i in range(15, len(df_5m) - 2):
            ts = df_5m.index[i]
            pkt_ts = ts.tz_convert(PKT) if ts.tzinfo else ts.tz_localize(PKT)
            hour = pkt_ts.hour
            minute = pkt_ts.minute

            # Only trade after Asian session closes (12:00 PKT)
            if not ((12 <= hour < 14) or (hour == 14 and minute <= 30) or (15 <= hour < 19)):
                continue

            if pkt_ts.date() in used_dates:
                continue

            lvl = levels_by_date.get(pkt_ts.date())
            if lvl is None:
                continue

            asian_high = lvl.get("today_asian_high", lvl.get("asian_high", np.nan))
            asian_low = lvl.get("today_asian_low", lvl.get("asian_low", np.nan))
            asian_regime = str(lvl.get("today_asian_regime", lvl.get("asian_regime", "Tight Range")))
            if pd.isna(asian_high) or pd.isna(asian_low):
                continue

            session = "London" if hour < 17 else "New York"
            window = df_5m.iloc[i - 8 : i + 1]
            c_prev2 = df_5m.iloc[i - 2]
            c_curr = df_5m.iloc[i]
            atr = float(c_curr["atr"]) if not np.isnan(c_curr["atr"]) else 1.0

            if asian_regime == "Tight Range" and (12 <= hour < 15):
                # Fade sweep above Asian High
                swept_high = window["high"].iloc[:-1].max() > asian_high and c_curr["close"] < asian_high
                fvg_bear = c_curr["high"] < c_prev2["low"]
                if swept_high and (fvg_bear or c_curr["close"] < window["low"].iloc[-3]):
                    entry = float(c_curr["close"])
                    sl = float(window["high"].max()) + max(0.3, atr * 0.25)
                    risk = abs(sl - entry)
                    if risk > 0.25:
                        tp = min(float(asian_low), entry - risk * 2.5)
                        signals.append(
                            {
                                "entry_time": ts,
                                "exit_time": None,
                                "direction": "Short",
                                "entry_price": entry,
                                "stop_loss": sl,
                                "take_profit": tp,
                                "session": session,
                                "asian_regime": "Tight Range",
                                "strategy_name": self.name,
                            }
                        )
                        used_dates.add(pkt_ts.date())
                        continue

                # Fade sweep below Asian Low
                swept_low = window["low"].iloc[:-1].min() < asian_low and c_curr["close"] > asian_low
                fvg_bull = c_curr["low"] > c_prev2["high"]
                if swept_low and (fvg_bull or c_curr["close"] > window["high"].iloc[-3]):
                    entry = float(c_curr["close"])
                    sl = float(window["low"].min()) - max(0.3, atr * 0.25)
                    risk = abs(entry - sl)
                    if risk > 0.25:
                        tp = max(float(asian_high), entry + risk * 2.5)
                        signals.append(
                            {
                                "entry_time": ts,
                                "exit_time": None,
                                "direction": "Long",
                                "entry_price": entry,
                                "stop_loss": sl,
                                "take_profit": tp,
                                "session": session,
                                "asian_regime": "Tight Range",
                                "strategy_name": self.name,
                            }
                        )
                        used_dates.add(pkt_ts.date())
                        continue

            elif asian_regime == "One-Way Trend":
                # Continuation pullback into 15m FVG
                sub_15 = df_15m.loc[:ts].tail(12)
                if len(sub_15) < 5:
                    continue
                asian_mid = (float(asian_high) + float(asian_low)) / 2.0
                fvgs = self.find_fvg(sub_15)
                if not fvgs:
                    continue
                last_fvg = fvgs[-1]

                if last_fvg["direction"] == "bullish" and c_curr["close"] > asian_mid:
                    if c_curr["low"] <= last_fvg["top"] and c_curr["close"] >= last_fvg["bottom"]:
                        entry = float(c_curr["close"])
                        sl = last_fvg["bottom"] - max(0.4, atr * 0.35)
                        risk = abs(entry - sl)
                        if risk > 0.25:
                            tp = entry + risk * 2.5
                            signals.append(
                                {
                                    "entry_time": ts,
                                    "exit_time": None,
                                    "direction": "Long",
                                    "entry_price": entry,
                                    "stop_loss": sl,
                                    "take_profit": tp,
                                    "session": session,
                                    "asian_regime": "One-Way Trend",
                                    "strategy_name": self.name,
                                }
                            )
                            used_dates.add(pkt_ts.date())
                            continue

                elif last_fvg["direction"] == "bearish" and c_curr["close"] < asian_mid:
                    if c_curr["high"] >= last_fvg["bottom"] and c_curr["close"] <= last_fvg["top"]:
                        entry = float(c_curr["close"])
                        sl = last_fvg["top"] + max(0.4, atr * 0.35)
                        risk = abs(sl - entry)
                        if risk > 0.25:
                            tp = entry - risk * 2.5
                            signals.append(
                                {
                                    "entry_time": ts,
                                    "exit_time": None,
                                    "direction": "Short",
                                    "entry_price": entry,
                                    "stop_loss": sl,
                                    "take_profit": tp,
                                    "session": session,
                                    "asian_regime": "One-Way Trend",
                                    "strategy_name": self.name,
                                }
                            )
                            used_dates.add(pkt_ts.date())

        return signals

