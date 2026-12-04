"""
Strategy 4: NY & London Open Silver Bullet
- Strict time-window execution:
  - London Open Silver Bullet: 12:00-13:00 PKT (03:00-04:00 EST)
  - NY AM Silver Bullet: 19:00-20:00 PKT (10:00-11:00 EST)
- Liquidity sweep of prior closed 1H high/low
- First 3m/5m FVG after displacement
- Fixed 1:2.5 R:R target (midpoint of 1:2 and 1:3 targets)
"""

from __future__ import annotations

from typing import Any, Dict, List

import numpy as np
import pandas as pd

from .base import BaseStrategy, PKT


class Strategy_4_NY_Silver_Bullet(BaseStrategy):
    name = "Strategy_4_NY_Silver_Bullet"

    def generate_signals(
        self,
        data: Dict[str, pd.DataFrame],
        daily_levels: pd.DataFrame | Dict[str, Any],
    ) -> List[Dict[str, Any]]:
        df_3m = data.get("3m")
        df_1h = data.get("1h")
        if df_3m is None or df_3m.empty or df_1h is None or df_1h.empty:
            return []

        df_3m = df_3m.copy()
        df_3m["atr"] = self.compute_atr(df_3m, 14)

        levels_df = daily_levels if isinstance(daily_levels, pd.DataFrame) else pd.DataFrame()
        levels_by_date = {idx.date(): row for idx, row in levels_df.iterrows()} if not levels_df.empty else {}

        # Strictly closed prior 1H high / low
        h1_prev_high = df_1h["high"].shift(1)
        h1_prev_low = df_1h["low"].shift(1)

        signals: List[Dict[str, Any]] = []
        used_windows: set[tuple] = set()

        for i in range(10, len(df_3m) - 2):
            ts = df_3m.index[i]
            pkt_ts = ts.tz_convert(PKT) if ts.tzinfo else ts.tz_localize(PKT)
            hour = pkt_ts.hour

            # Strict Silver Bullet 1-hour windows
            if hour == 12:
                session = "London"
            elif hour == 19:
                session = "New York"
            else:
                continue

            win_key = (pkt_ts.date(), hour)
            if win_key in used_windows:
                continue

            prior_h1_h = h1_prev_high.loc[:ts]
            prior_h1_l = h1_prev_low.loc[:ts]
            if prior_h1_h.empty or pd.isna(prior_h1_h.iloc[-1]):
                continue

            prev_1h_high = float(prior_h1_h.iloc[-1])
            prev_1h_low = float(prior_h1_l.iloc[-1])

            lvl = levels_by_date.get(pkt_ts.date())
            asian_regime = str(lvl.get("today_asian_regime", lvl.get("asian_regime", "Tight Range"))) if lvl is not None else "Tight Range"

            window = df_3m.iloc[i - 6 : i + 1]
            c0 = df_3m.iloc[i - 2]
            c2 = df_3m.iloc[i]
            atr = float(c2["atr"]) if not np.isnan(c2["atr"]) else 0.8

            # Bullish Silver Bullet: sweep below prior 1H low -> 3m bullish FVG
            if window["low"].iloc[:-1].min() < prev_1h_low and c2["low"] > c0["high"]:
                entry = (float(c2["low"]) + float(c0["high"])) / 2.0
                sl = float(window["low"].min()) - max(0.25, atr * 0.25)
                risk = abs(entry - sl)
                if risk > 0.2:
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
                            "asian_regime": asian_regime,
                            "strategy_name": self.name,
                        }
                    )
                    used_windows.add(win_key)
                    continue

            # Bearish Silver Bullet: sweep above prior 1H high -> 3m bearish FVG
            if window["high"].iloc[:-1].max() > prev_1h_high and c2["high"] < c0["low"]:
                entry = (float(c0["low"]) + float(c2["high"])) / 2.0
                sl = float(window["high"].max()) + max(0.25, atr * 0.25)
                risk = abs(sl - entry)
                if risk > 0.2:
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
                            "asian_regime": asian_regime,
                            "strategy_name": self.name,
                        }
                    )
                    used_windows.add(win_key)

        return signals

