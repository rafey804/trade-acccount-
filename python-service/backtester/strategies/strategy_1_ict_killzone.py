"""
Strategy 1: ICT 2022 Killzone Model
- HTF (1h / 4h) bias via strictly closed higher-timeframe structure
- PDH/PDL or Asian High/Low liquidity sweep during London (12:00-15:00 PKT) or NY (17:00-21:00 PKT) killzones
- 5m Displacement (>1.4x ATR) + Market Structure Shift (MSS/CHoCH)
- Limit entry at 5m Fair Value Gap (FVG) 50% Consequent Encroachment (CE)
- SL beyond sweep wick, TP at 1:3 R:R
"""

from __future__ import annotations

from typing import Any, Dict, List

import numpy as np
import pandas as pd

from .base import BaseStrategy, PKT


class Strategy_1_ICT_2022_Killzone(BaseStrategy):
    name = "Strategy_1_ICT_2022_Killzone"

    def generate_signals(
        self,
        data: Dict[str, pd.DataFrame],
        daily_levels: pd.DataFrame | Dict[str, Any],
    ) -> List[Dict[str, Any]]:
        df_5m = data.get("5m")
        df_1h = data.get("1h")
        if df_5m is None or df_5m.empty or df_1h is None or df_1h.empty:
            return []

        df_5m = df_5m.copy()
        df_5m["atr"] = self.compute_atr(df_5m, 14)
        df_5m["body"] = (df_5m["close"] - df_5m["open"]).abs()

        # Closed 1H EMA bias (strictly shifted by 1 closed 1H bar)
        h1_ema_fast = df_1h["close"].ewm(span=12, adjust=False).mean().shift(1)
        h1_ema_slow = df_1h["close"].ewm(span=36, adjust=False).mean().shift(1)
        h1_bias = pd.Series(
            np.where(h1_ema_fast > h1_ema_slow, "bullish", "bearish"),
            index=df_1h.index,
        )

        # Map daily levels by PKT date
        levels_df = daily_levels if isinstance(daily_levels, pd.DataFrame) else pd.DataFrame()
        if not levels_df.empty:
            levels_by_date = {idx.date(): row for idx, row in levels_df.iterrows()}
        else:
            levels_by_date = {}

        signals: List[Dict[str, Any]] = []
        used_days: set[tuple] = set()

        idx_5m = df_5m.index
        for i in range(25, len(df_5m) - 5):
            ts = idx_5m[i]
            pkt_ts = ts.tz_convert(PKT) if ts.tzinfo else ts.tz_localize(PKT)
            hour = pkt_ts.hour

            # Killzone filter: London (12-15 PKT) or NY (17-21 PKT)
            if 12 <= hour < 15:
                session = "London"
            elif 17 <= hour < 21:
                session = "New York"
            else:
                continue

            day_key = (pkt_ts.date(), session)
            if day_key in used_days:
                continue

            lvl = levels_by_date.get(pkt_ts.date())
            if lvl is None:
                continue

            pdh = lvl.get("PDH", np.nan)
            pdl = lvl.get("PDL", np.nan)
            asian_high = lvl.get("today_asian_high", lvl.get("asian_high", np.nan))
            asian_low = lvl.get("today_asian_low", lvl.get("asian_low", np.nan))
            asian_regime = str(lvl.get("today_asian_regime", lvl.get("asian_regime", "Tight Range")))

            # Strictly closed 1H bias prior to current bar
            prior_h1 = h1_bias.loc[:ts]
            if prior_h1.empty:
                continue
            htf_bias = prior_h1.iloc[-1]

            window = df_5m.iloc[i - 12 : i + 1]
            c_prev2 = df_5m.iloc[i - 2]
            c_disp = df_5m.iloc[i - 1]
            c_curr = df_5m.iloc[i]
            atr = float(c_disp["atr"]) if not np.isnan(c_disp["atr"]) else 1.0

            # Check bullish setup: sweep below PDL or Asian Low + bullish displacement + bullish FVG
            low_levels = [x for x in (pdl, asian_low) if pd.notna(x)]
            high_levels = [x for x in (pdh, asian_high) if pd.notna(x)]

            # Bullish 2022 model
            if htf_bias == "bullish" and low_levels:
                sweep_lvl = min(low_levels)
                swept_low = window["low"].iloc[:-2].min() < sweep_lvl
                recent_swing_high = window["high"].iloc[:-2].max()
                disp_bull = (c_disp["close"] > c_disp["open"]) and (c_disp["body"] > 1.3 * atr)
                mss_bull = c_disp["close"] > recent_swing_high
                fvg_bull = c_curr["low"] > c_prev2["high"]

                if swept_low and (disp_bull or mss_bull) and fvg_bull:
                    entry = (float(c_curr["low"]) + float(c_prev2["high"])) / 2.0
                    sl = float(window["low"].min()) - max(0.3, atr * 0.25)
                    risk = abs(entry - sl)
                    if risk > 0.2:
                        tp = entry + risk * 3.0
                        signals.append(
                            {
                                "entry_time": ts,
                                "exit_time": None,
                                "direction": "Long",
                                "entry_price": entry,
                                "stop_loss": sl,
                                "take_profit": tp,
                                "session": session,
                                "asian_regime": asian_regime,
                                "strategy_name": self.name,
                            }
                        )
                        used_days.add(day_key)
                        continue

            # Bearish 2022 model
            if htf_bias == "bearish" and high_levels:
                sweep_lvl = max(high_levels)
                swept_high = window["high"].iloc[:-2].max() > sweep_lvl
                recent_swing_low = window["low"].iloc[:-2].min()
                disp_bear = (c_disp["close"] < c_disp["open"]) and (c_disp["body"] > 1.3 * atr)
                mss_bear = c_disp["close"] < recent_swing_low
                fvg_bear = c_curr["high"] < c_prev2["low"]

                if swept_high and (disp_bear or mss_bear) and fvg_bear:
                    entry = (float(c_prev2["low"]) + float(c_curr["high"])) / 2.0
                    sl = float(window["high"].max()) + max(0.3, atr * 0.25)
                    risk = abs(sl - entry)
                    if risk > 0.2:
                        tp = entry - risk * 3.0
                        signals.append(
                            {
                                "entry_time": ts,
                                "exit_time": None,
                                "direction": "Short",
                                "entry_price": entry,
                                "stop_loss": sl,
                                "take_profit": tp,
                                "session": session,
                                "asian_regime": asian_regime,
                                "strategy_name": self.name,
                            }
                        )
                        used_days.add(day_key)

        return signals

