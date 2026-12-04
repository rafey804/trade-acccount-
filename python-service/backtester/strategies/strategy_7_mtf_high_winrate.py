"""
Strategy 7: Institutional MTF High-Win-Rate Trend Pullback (4H + 1H + 15m + 1m)
Designed for 60%-70%+ Win Rate & Prop-Firm Safety (<3% Max DD):
- 4H Regime (strictly closed): EMA 20 > EMA 50 (Bullish) / EMA 20 < EMA 50 (Bearish)
- 1H Momentum (strictly closed): EMA 9 > EMA 21 + RSI(14) in healthy trend zone
- 15m Pullback Value Zone (strictly closed): Price tests 15m EMA 20 & rejects back in trend direction
- 1m Execution Trigger: London (12-16 PKT) & NY (17-21 PKT) killzones + 1m confirmation
- Risk Geometry: 15m ATR-buffered swing SL, 1:1.5 R:R TP, Breakeven at 1:1.0 R:R
"""

from __future__ import annotations

from typing import Any, Dict, List

import numpy as np
import pandas as pd

from .base import BaseStrategy, PKT


class Strategy_7_MTF_High_WinRate(BaseStrategy):
    name = "Strategy_7_MTF_High_WinRate"

    @staticmethod
    def _rsi(series: pd.Series, period: int = 14) -> pd.Series:
        delta = series.diff()
        gain = delta.clip(lower=0.0).ewm(alpha=1.0 / period, adjust=False).mean()
        loss = (-delta.clip(upper=0.0)).ewm(alpha=1.0 / period, adjust=False).mean()
        rs = gain / loss.replace(0.0, np.nan)
        return 100.0 - (100.0 / (1.0 + rs))

    def generate_signals(
        self,
        data: Dict[str, pd.DataFrame],
        daily_levels: pd.DataFrame | Dict[str, Any],
    ) -> List[Dict[str, Any]]:
        df_1m = data.get("1m")
        df_15m = data.get("15m")
        df_1h = data.get("1h")
        df_4h = data.get("4h")
        if any(d is None or d.empty for d in (df_1m, df_15m, df_1h, df_4h)):
            return []

        # 1. Strictly closed 4H trend bias
        h4_ema20 = df_4h["close"].ewm(span=20, adjust=False).mean().shift(1)
        h4_ema50 = df_4h["close"].ewm(span=50, adjust=False).mean().shift(1)
        h4_close = df_4h["close"].shift(1)
        h4_bull = (h4_ema20 > h4_ema50) & (h4_close > h4_ema20)
        h4_bear = (h4_ema20 < h4_ema50) & (h4_close < h4_ema20)
        h4_bias = pd.Series(
            np.where(h4_bull, "bullish", np.where(h4_bear, "bearish", "neutral")),
            index=df_4h.index,
        )

        # 2. Strictly closed 1H momentum & RSI
        h1_ema9 = df_1h["close"].ewm(span=9, adjust=False).mean().shift(1)
        h1_ema21 = df_1h["close"].ewm(span=21, adjust=False).mean().shift(1)
        h1_rsi = self._rsi(df_1h["close"], 14).shift(1)
        h1_bull = (h1_ema9 > h1_ema21) & (h1_rsi >= 48.0) & (h1_rsi <= 72.0)
        h1_bear = (h1_ema9 < h1_ema21) & (h1_rsi >= 28.0) & (h1_rsi <= 52.0)
        h1_state = pd.Series(
            np.where(h1_bull, "bullish", np.where(h1_bear, "bearish", "neutral")),
            index=df_1h.index,
        )

        # 3. Strictly closed 15m pullback & ATR
        m15 = df_15m.copy()
        m15["ema20"] = m15["close"].ewm(span=20, adjust=False).mean()
        m15["atr"] = self.compute_atr(m15, 14)

        levels_df = daily_levels if isinstance(daily_levels, pd.DataFrame) else pd.DataFrame()
        levels_by_date = {idx.date(): row for idx, row in levels_df.iterrows()} if not levels_df.empty else {}

        signals: List[Dict[str, Any]] = []
        last_signal_ts: pd.Timestamp | None = None

        # Iterate over closed 15m bars and refine entry on 1m
        for i in range(25, len(m15) - 2):
            ts15 = m15.index[i]
            if last_signal_ts is not None and (ts15 - last_signal_ts) < pd.Timedelta(hours=2):
                continue

            pkt_ts = ts15.tz_convert(PKT) if ts15.tzinfo else ts15.tz_localize(PKT)
            hour = pkt_ts.hour
            if 12 <= hour < 16:
                session = "London"
            elif 17 <= hour < 22:
                session = "New York"
            else:
                continue

            prior_h4 = h4_bias.loc[:ts15]
            prior_h1 = h1_state.loc[:ts15]
            if prior_h4.empty or prior_h1.empty:
                continue
            b4 = prior_h4.iloc[-1]
            b1 = prior_h1.iloc[-1]
            if b4 == "neutral" or b4 != b1:
                continue

            c15 = m15.iloc[i]
            ema20_15 = float(c15["ema20"])
            atr15 = float(c15["atr"]) if not np.isnan(c15["atr"]) else 2.5
            swing_win = m15.iloc[i - 6 : i + 1]

            lvl = levels_by_date.get(pkt_ts.date())
            asian_regime = str(lvl.get("today_asian_regime", lvl.get("asian_regime", "Tight Range"))) if lvl is not None else "Tight Range"

            # Bullish 15m pullback to EMA20 + rejection close above EMA20
            if b4 == "bullish":
                touched_value = float(c15["low"]) <= ema20_15 + atr15 * 0.25
                rejected_up = float(c15["close"]) > ema20_15 and float(c15["close"]) > float(c15["open"])
                if touched_value and rejected_up:
                    # 1m confirmation in next 10 minutes
                    sub_1m = df_1m.loc[(df_1m.index > ts15) & (df_1m.index <= ts15 + pd.Timedelta(minutes=10))]
                    if len(sub_1m) >= 2:
                        for j in range(1, len(sub_1m)):
                            bar1 = sub_1m.iloc[j]
                            prev1 = sub_1m.iloc[j - 1]
                            if float(bar1["close"]) > float(prev1["high"]) and float(bar1["close"]) > float(bar1["open"]):
                                entry_ts = sub_1m.index[j]
                                entry = float(bar1["close"])
                                sl = float(swing_win["low"].min()) - max(1.0, atr15 * 0.6)
                                risk = abs(entry - sl)
                                if 1.5 <= risk <= 30.0:
                                    tp = entry + risk * 1.5
                                    signals.append(
                                        {
                                            "entry_time": entry_ts,
                                            "exit_time": None,
                                            "direction": "Long",
                                            "entry_price": entry,
                                            "stop_loss": sl,
                                            "take_profit": tp,
                                            "be_trigger_r": 1.0,
                                            "session": session,
                                            "asian_regime": asian_regime,
                                            "strategy_name": self.name,
                                        }
                                    )
                                    last_signal_ts = entry_ts
                                break

            # Bearish 15m pullback to EMA20 + rejection close below EMA20
            elif b4 == "bearish":
                touched_value = float(c15["high"]) >= ema20_15 - atr15 * 0.25
                rejected_down = float(c15["close"]) < ema20_15 and float(c15["close"]) < float(c15["open"])
                if touched_value and rejected_down:
                    sub_1m = df_1m.loc[(df_1m.index > ts15) & (df_1m.index <= ts15 + pd.Timedelta(minutes=10))]
                    if len(sub_1m) >= 2:
                        for j in range(1, len(sub_1m)):
                            bar1 = sub_1m.iloc[j]
                            prev1 = sub_1m.iloc[j - 1]
                            if float(bar1["close"]) < float(prev1["low"]) and float(bar1["close"]) < float(bar1["open"]):
                                entry_ts = sub_1m.index[j]
                                entry = float(bar1["close"])
                                sl = float(swing_win["high"].max()) + max(1.0, atr15 * 0.6)
                                risk = abs(sl - entry)
                                if 1.5 <= risk <= 30.0:
                                    tp = entry - risk * 1.5
                                    signals.append(
                                        {
                                            "entry_time": entry_ts,
                                            "exit_time": None,
                                            "direction": "Short",
                                            "entry_price": entry,
                                            "stop_loss": sl,
                                            "take_profit": tp,
                                            "be_trigger_r": 1.0,
                                            "session": session,
                                            "asian_regime": asian_regime,
                                            "strategy_name": self.name,
                                        }
                                    )
                                    last_signal_ts = entry_ts
                                break

        return signals

