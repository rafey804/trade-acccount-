"""
Strategy 6: User's Custom Liquidity Sweep & Zone Reclaim Strategy
- Key Levels: PDH/PDL (strongest), EQH/EQL (equal highs/lows), and 1H Swing High/Low
- HTF Trend Filter: Do not trade against 4H trend (strictly closed 4H EMA 20/50)
- Entry Confirmation:
  1) Single-candle wick rejection closing back inside the level/zone on 15m, OR
  2) 1-3 candle fakeout closing outside the level followed by a 15m reclaim candle closing back inside
- SL: Beyond the sweep wick extreme
- TP: 1:3 R:R, with 50% partial profit booked at 1:2 R:R and SL moved to Breakeven
"""

from __future__ import annotations

from typing import Any, Dict, List

import numpy as np
import pandas as pd

from .base import BaseStrategy, PKT


class Strategy_6_User_Liquidity_Sweep(BaseStrategy):
    name = "Strategy_6_User_Liquidity_Sweep"

    def generate_signals(
        self,
        data: Dict[str, pd.DataFrame],
        daily_levels: pd.DataFrame | Dict[str, Any],
    ) -> List[Dict[str, Any]]:
        df_15m = data.get("15m")
        df_1h = data.get("1h")
        df_4h = data.get("4h")
        if df_15m is None or df_15m.empty or df_1h is None or df_1h.empty or df_4h is None or df_4h.empty:
            return []

        df_15m = df_15m.copy()
        df_15m["atr"] = self.compute_atr(df_15m, 14)

        # Strictly closed 4H trend filter (EMA 20 vs EMA 50 shifted by 1 closed bar)
        ema_fast = df_4h["close"].ewm(span=20, adjust=False).mean().shift(1)
        ema_slow = df_4h["close"].ewm(span=50, adjust=False).mean().shift(1)
        h4_trend = pd.Series(
            np.where(ema_fast > ema_slow, "bullish", "bearish"),
            index=df_4h.index,
        )

        # Strictly closed 1H swing highs/lows & EQH/EQL (lookback 24 bars = 1 day)
        h1_high_shifted = df_1h["high"].shift(1)
        h1_low_shifted = df_1h["low"].shift(1)

        levels_df = daily_levels if isinstance(daily_levels, pd.DataFrame) else pd.DataFrame()
        levels_by_date = {idx.date(): row for idx, row in levels_df.iterrows()} if not levels_df.empty else {}

        signals: List[Dict[str, Any]] = []
        last_signal_ts: pd.Timestamp | None = None

        for i in range(16, len(df_15m) - 2):
            ts = df_15m.index[i]
            if last_signal_ts is not None and (ts - last_signal_ts) < pd.Timedelta(hours=3):
                continue

            pkt_ts = ts.tz_convert(PKT) if ts.tzinfo else ts.tz_localize(PKT)
            hour = pkt_ts.hour
            session = "London" if 12 <= hour < 17 else ("New York" if 17 <= hour < 22 else "Asian")

            prior_trend = h4_trend.loc[:ts]
            if prior_trend.empty:
                continue
            trend = prior_trend.iloc[-1]

            lvl = levels_by_date.get(pkt_ts.date())
            pdh = float(lvl["PDH"]) if lvl is not None and pd.notna(lvl.get("PDH")) else np.nan
            pdl = float(lvl["PDL"]) if lvl is not None and pd.notna(lvl.get("PDL")) else np.nan
            asian_regime = str(lvl.get("today_asian_regime", lvl.get("asian_regime", "Tight Range"))) if lvl is not None else "Tight Range"

            # Closed 1H swing high/low & EQH/EQL from prior 24h
            prior_h1_h = h1_high_shifted.loc[:ts].dropna().tail(24)
            prior_h1_l = h1_low_shifted.loc[:ts].dropna().tail(24)
            if len(prior_h1_h) < 6:
                continue

            swing_high = float(prior_h1_h.max())
            swing_low = float(prior_h1_l.min())

            # Detect EQH / EQL (two 1H highs/lows within $1.50 tolerance)
            eqh_candidates = [float(x) for x in prior_h1_h.nlargest(3)]
            eql_candidates = [float(x) for x in prior_h1_l.nsmallest(3)]
            eqh = eqh_candidates[0] if len(eqh_candidates) >= 2 and abs(eqh_candidates[0] - eqh_candidates[1]) <= 2.0 else np.nan
            eql = eql_candidates[0] if len(eql_candidates) >= 2 and abs(eql_candidates[0] - eql_candidates[1]) <= 2.0 else np.nan

            c_curr = df_15m.iloc[i]
            sweep_win = df_15m.iloc[i - 4 : i + 1]  # last 1-4 bars (wick or 2-3 candle fakeout)
            atr = float(c_curr["atr"]) if not np.isnan(c_curr["atr"]) else 2.0

            # Bullish Liquidity Sweep (only with bullish 4H trend)
            if trend == "bullish":
                low_levels = [x for x in (pdl, eql, swing_low) if pd.notna(x)]
                if low_levels:
                    # Prefer PDL first (strongest), then EQL, then Swing Low
                    target_lvl = None
                    for cand in low_levels:
                        swept_below = float(sweep_win["low"].min()) < cand
                        reclaimed = float(c_curr["close"]) > cand and float(c_curr["close"]) > float(c_curr["open"])
                        if swept_below and reclaimed:
                            target_lvl = cand
                            break

                    if target_lvl is not None:
                        entry = float(c_curr["close"])
                        sl = float(sweep_win["low"].min()) - max(0.5, atr * 0.15)
                        risk = abs(entry - sl)
                        if 1.0 <= risk <= 35.0:
                            tp = entry + risk * 3.0
                            signals.append(
                                {
                                    "entry_time": ts,
                                    "exit_time": None,
                                    "direction": "Long",
                                    "entry_price": entry,
                                    "stop_loss": sl,
                                    "take_profit": tp,
                                    "partial_tp_r": 2.0,
                                    "partial_pct": 0.5,
                                    "be_trigger_r": 2.0,
                                    "session": session,
                                    "asian_regime": asian_regime,
                                    "strategy_name": self.name,
                                }
                            )
                            last_signal_ts = ts
                            continue

            # Bearish Liquidity Sweep (only with bearish 4H trend)
            if trend == "bearish":
                high_levels = [x for x in (pdh, eqh, swing_high) if pd.notna(x)]
                if high_levels:
                    target_lvl = None
                    for cand in high_levels:
                        swept_above = float(sweep_win["high"].max()) > cand
                        reclaimed = float(c_curr["close"]) < cand and float(c_curr["close"]) < float(c_curr["open"])
                        if swept_above and reclaimed:
                            target_lvl = cand
                            break

                    if target_lvl is not None:
                        entry = float(c_curr["close"])
                        sl = float(sweep_win["high"].max()) + max(0.5, atr * 0.15)
                        risk = abs(sl - entry)
                        if 1.0 <= risk <= 35.0:
                            tp = entry - risk * 3.0
                            signals.append(
                                {
                                    "entry_time": ts,
                                    "exit_time": None,
                                    "direction": "Short",
                                    "entry_price": entry,
                                    "stop_loss": sl,
                                    "take_profit": tp,
                                    "partial_tp_r": 2.0,
                                    "partial_pct": 0.5,
                                    "be_trigger_r": 2.0,
                                    "session": session,
                                    "asian_regime": asian_regime,
                                    "strategy_name": self.name,
                                }
                            )
                            last_signal_ts = ts

        return signals

