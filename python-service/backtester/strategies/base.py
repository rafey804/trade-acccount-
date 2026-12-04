"""
base.py - Abstract base class for all backtesting strategies.

Provides common SMC/ICT utility methods used across strategies:
  - Swing high/low detection
  - Fair Value Gap (FVG) identification
  - Order Block (OB) detection
  - Market Structure Shift (MSS) / Change of Character (CHoCH)
  - Optimal Trade Entry (OTE) zone calculation
  - Inducement (IDM) sweep detection
  - Premium/Discount zone calculation
  - Session time helpers (London, New York, Asian)
"""

from __future__ import annotations

import abc
from datetime import datetime, time, timedelta, timezone
from typing import Any

import numpy as np
import pandas as pd

# ---------------------------------------------------------------------------
# Pakistan Standard Time offset (+05:00)
# ---------------------------------------------------------------------------
PKT = timezone(timedelta(hours=5))


class BaseStrategy(abc.ABC):
    """Abstract base class every strategy must inherit from."""

    name: str = "BaseStrategy"

    # --------------------------------------------------------------------- #
    #  Abstract interface                                                     #
    # --------------------------------------------------------------------- #
    @abc.abstractmethod
    def generate_signals(
        self,
        data: dict[str, pd.DataFrame],
        daily_levels: dict[str, Any],
    ) -> list[dict[str, Any]]:
        """Return a list of signal dicts.

        Parameters
        ----------
        data : dict[str, pd.DataFrame]
            Keyed by timeframe string (e.g. ``"1m"``, ``"5m"``, ``"15m"``,
            ``"1H"``, ``"4H"``, ``"D"``).  Each DataFrame has at minimum
            columns: ``open``, ``high``, ``low``, ``close``, ``volume``, and
            a ``DatetimeIndex`` in UTC.
        daily_levels : dict
            Pre-computed daily reference levels.  Expected keys include at
            least ``PDH`` (Previous Day High), ``PDL`` (Previous Day Low),
            ``PWH`` (Previous Week High), ``PWL`` (Previous Week Low),
            ``session_open``, ``asian_high``, ``asian_low``.

        Returns
        -------
        list[dict]
            Each dict must contain:
            ``entry_time``, ``exit_time``, ``direction`` (``"long"``/``"short"``),
            ``entry_price``, ``stop_loss``, ``take_profit``, ``session``,
            ``asian_regime``, ``strategy_name``.
        """
        ...

    # --------------------------------------------------------------------- #
    #  Signal-dict factory                                                    #
    # --------------------------------------------------------------------- #
    def _make_signal(
        self,
        entry_time: datetime,
        exit_time: datetime | None,
        direction: str,
        entry_price: float,
        stop_loss: float,
        take_profit: float,
        session: str,
        asian_regime: str,
        strategy_name: str | None = None,
    ) -> dict[str, Any]:
        """Build a normalised signal dictionary."""
        return {
            "entry_time": entry_time,
            "exit_time": exit_time,
            "direction": direction,
            "entry_price": float(entry_price),
            "stop_loss": float(stop_loss),
            "take_profit": float(take_profit),
            "session": session,
            "asian_regime": asian_regime,
            "strategy_name": strategy_name or self.name,
        }

    # --------------------------------------------------------------------- #
    #  Swing structure                                                        #
    # --------------------------------------------------------------------- #
    @staticmethod
    def find_swing_highs(
        df: pd.DataFrame, left: int = 3, right: int = 3
    ) -> pd.Series:
        """Return a boolean Series marking swing highs."""
        highs = df["high"]
        swing = pd.Series(False, index=df.index)
        for i in range(left, len(highs) - right):
            window_left = highs.iloc[i - left : i]
            window_right = highs.iloc[i + 1 : i + right + 1]
            if (highs.iloc[i] >= window_left).all() and (
                highs.iloc[i] >= window_right
            ).all():
                swing.iloc[i] = True
        return swing

    @staticmethod
    def find_swing_lows(
        df: pd.DataFrame, left: int = 3, right: int = 3
    ) -> pd.Series:
        """Return a boolean Series marking swing lows."""
        lows = df["low"]
        swing = pd.Series(False, index=df.index)
        for i in range(left, len(lows) - right):
            window_left = lows.iloc[i - left : i]
            window_right = lows.iloc[i + 1 : i + right + 1]
            if (lows.iloc[i] <= window_left).all() and (
                lows.iloc[i] <= window_right
            ).all():
                swing.iloc[i] = True
        return swing

    @staticmethod
    def get_swing_points(
        df: pd.DataFrame, left: int = 3, right: int = 3
    ) -> list[dict[str, Any]]:
        """Return list of dicts with ``type`` (``'HH'``/``'HL'``/``'LH'``/``'LL'``),
        ``price``, ``time``, ``index``."""
        points: list[dict[str, Any]] = []
        swing_highs = BaseStrategy.find_swing_highs(df, left, right)
        swing_lows = BaseStrategy.find_swing_lows(df, left, right)

        last_high: float | None = None
        last_low: float | None = None

        for idx in df.index:
            if swing_highs.loc[idx]:
                price = df.loc[idx, "high"]
                label = "HH" if last_high is None or price > last_high else "LH"
                points.append(
                    {"type": label, "price": price, "time": idx, "index": idx}
                )
                last_high = price
            if swing_lows.loc[idx]:
                price = df.loc[idx, "low"]
                label = "HL" if last_low is None or price > last_low else "LL"
                points.append(
                    {"type": label, "price": price, "time": idx, "index": idx}
                )
                last_low = price
        return points

    # --------------------------------------------------------------------- #
    #  Fair Value Gaps                                                        #
    # --------------------------------------------------------------------- #
    @staticmethod
    def find_fvg(df: pd.DataFrame, min_gap_pips: float = 0.0) -> list[dict[str, Any]]:
        """Detect Fair Value Gaps (3-candle imbalance).

        Returns list of dicts with keys:
        ``direction`` (``"bullish"``/``"bearish"``), ``top``, ``bottom``,
        ``midpoint``, ``time``, ``candle_index``.
        """
        fvgs: list[dict[str, Any]] = []
        if len(df) < 3:
            return fvgs

        for i in range(2, len(df)):
            c0 = df.iloc[i - 2]  # first candle
            c2 = df.iloc[i]  # third candle

            # Bullish FVG: gap between candle-1 high and candle-3 low
            if c2["low"] > c0["high"]:
                gap = c2["low"] - c0["high"]
                if gap >= min_gap_pips:
                    fvgs.append(
                        {
                            "direction": "bullish",
                            "top": float(c2["low"]),
                            "bottom": float(c0["high"]),
                            "midpoint": float((c2["low"] + c0["high"]) / 2),
                            "time": df.index[i],
                            "candle_index": i,
                        }
                    )

            # Bearish FVG: gap between candle-3 high and candle-1 low
            if c2["high"] < c0["low"]:
                gap = c0["low"] - c2["high"]
                if gap >= min_gap_pips:
                    fvgs.append(
                        {
                            "direction": "bearish",
                            "top": float(c0["low"]),
                            "bottom": float(c2["high"]),
                            "midpoint": float((c0["low"] + c2["high"]) / 2),
                            "time": df.index[i],
                            "candle_index": i,
                        }
                    )
        return fvgs

    # --------------------------------------------------------------------- #
    #  Order Blocks                                                           #
    # --------------------------------------------------------------------- #
    @staticmethod
    def find_order_blocks(
        df: pd.DataFrame, strength: int = 1
    ) -> list[dict[str, Any]]:
        """Detect Order Blocks (last opposing candle before impulsive move).

        ``strength`` controls the minimum number of continuation candles
        after the OB candle.
        """
        obs: list[dict[str, Any]] = []
        if len(df) < strength + 2:
            return obs

        for i in range(1, len(df) - strength):
            ob_candle = df.iloc[i - 1]
            impulse_candle = df.iloc[i]

            # Bullish OB: bearish candle followed by strong bullish move
            if ob_candle["close"] < ob_candle["open"]:
                bullish_continuation = all(
                    df.iloc[i + k]["close"] > df.iloc[i + k]["open"]
                    for k in range(strength)
                )
                if (
                    impulse_candle["close"] > impulse_candle["open"]
                    and impulse_candle["close"] > ob_candle["high"]
                    and bullish_continuation
                ):
                    obs.append(
                        {
                            "direction": "bullish",
                            "top": float(ob_candle["high"]),
                            "bottom": float(ob_candle["low"]),
                            "midpoint": float(
                                (ob_candle["high"] + ob_candle["low"]) / 2
                            ),
                            "body_top": float(ob_candle["open"]),
                            "body_bottom": float(ob_candle["close"]),
                            "time": df.index[i - 1],
                            "candle_index": i - 1,
                        }
                    )

            # Bearish OB: bullish candle followed by strong bearish move
            if ob_candle["close"] > ob_candle["open"]:
                bearish_continuation = all(
                    df.iloc[i + k]["close"] < df.iloc[i + k]["open"]
                    for k in range(strength)
                )
                if (
                    impulse_candle["close"] < impulse_candle["open"]
                    and impulse_candle["close"] < ob_candle["low"]
                    and bearish_continuation
                ):
                    obs.append(
                        {
                            "direction": "bearish",
                            "top": float(ob_candle["high"]),
                            "bottom": float(ob_candle["low"]),
                            "midpoint": float(
                                (ob_candle["high"] + ob_candle["low"]) / 2
                            ),
                            "body_top": float(ob_candle["close"]),
                            "body_bottom": float(ob_candle["open"]),
                            "time": df.index[i - 1],
                            "candle_index": i - 1,
                        }
                    )
        return obs

    # --------------------------------------------------------------------- #
    #  Market Structure Shift (MSS) / Change of Character (CHoCH)            #
    # --------------------------------------------------------------------- #
    @staticmethod
    def detect_mss(
        df: pd.DataFrame, swing_left: int = 3, swing_right: int = 1
    ) -> list[dict[str, Any]]:
        """Detect Market Structure Shifts.

        An MSS occurs when price breaks a recent swing high (bullish MSS)
        or swing low (bearish MSS) with a full candle body close beyond the
        level.

        Returns list of dicts with ``direction``, ``break_level``,
        ``break_time``, ``break_index``.
        """
        mss_events: list[dict[str, Any]] = []
        swing_points = BaseStrategy.get_swing_points(df, swing_left, swing_right)

        recent_swing_high: float | None = None
        recent_swing_low: float | None = None
        recent_sh_time = None
        recent_sl_time = None

        for pt in swing_points:
            if pt["type"] in ("HH", "LH"):
                recent_swing_high = pt["price"]
                recent_sh_time = pt["time"]
            elif pt["type"] in ("LL", "HL"):
                recent_swing_low = pt["price"]
                recent_sl_time = pt["time"]

        if recent_swing_high is None and recent_swing_low is None:
            return mss_events

        for i in range(1, len(df)):
            candle = df.iloc[i]
            prev = df.iloc[i - 1]

            # Bullish MSS: close above recent swing high
            if recent_swing_high is not None and candle["close"] > recent_swing_high:
                if prev["close"] <= recent_swing_high:
                    mss_events.append(
                        {
                            "direction": "bullish",
                            "break_level": recent_swing_high,
                            "break_time": df.index[i],
                            "break_index": i,
                            "swing_time": recent_sh_time,
                        }
                    )
                    recent_swing_high = None  # consumed

            # Bearish MSS: close below recent swing low
            if recent_swing_low is not None and candle["close"] < recent_swing_low:
                if prev["close"] >= recent_swing_low:
                    mss_events.append(
                        {
                            "direction": "bearish",
                            "break_level": recent_swing_low,
                            "break_time": df.index[i],
                            "break_index": i,
                            "swing_time": recent_sl_time,
                        }
                    )
                    recent_swing_low = None

        return mss_events

    @staticmethod
    def detect_choch(
        df: pd.DataFrame, swing_left: int = 3, swing_right: int = 1
    ) -> list[dict[str, Any]]:
        """Detect Change of Character events.

        A CHoCH is a structure break that *reverses* the prevailing trend
        direction (e.g. series of HH/HL broken by a LL).
        """
        choch_events: list[dict[str, Any]] = []
        swings = BaseStrategy.get_swing_points(df, swing_left, swing_right)

        if len(swings) < 3:
            return choch_events

        prev_trend: str | None = None  # "bullish" or "bearish"

        for idx_s in range(1, len(swings)):
            pt = swings[idx_s]
            prev = swings[idx_s - 1]

            # Determine prevailing trend from last two swing points
            if prev["type"] in ("HH", "HL") and pt["type"] in ("HH", "HL"):
                current_trend = "bullish"
            elif prev["type"] in ("LH", "LL") and pt["type"] in ("LH", "LL"):
                current_trend = "bearish"
            else:
                current_trend = None

            if prev_trend is not None and current_trend is not None:
                if prev_trend != current_trend:
                    choch_events.append(
                        {
                            "direction": "bullish"
                            if current_trend == "bullish"
                            else "bearish",
                            "break_level": pt["price"],
                            "break_time": pt["time"],
                            "break_index": pt["index"],
                            "prev_trend": prev_trend,
                        }
                    )
            if current_trend is not None:
                prev_trend = current_trend

        return choch_events

    # --------------------------------------------------------------------- #
    #  Premium / Discount zones                                               #
    # --------------------------------------------------------------------- #
    @staticmethod
    def premium_discount_zone(
        swing_high: float, swing_low: float
    ) -> dict[str, float]:
        """Return equilibrium, premium, and discount boundaries."""
        eq = (swing_high + swing_low) / 2.0
        return {
            "equilibrium": eq,
            "premium_start": eq,
            "premium_end": swing_high,
            "discount_start": swing_low,
            "discount_end": eq,
        }

    # --------------------------------------------------------------------- #
    #  Optimal Trade Entry (OTE) - Fibonacci retracement                     #
    # --------------------------------------------------------------------- #
    @staticmethod
    def ote_zone(
        swing_high: float,
        swing_low: float,
        direction: str = "bullish",
        fib_start: float = 0.618,
        fib_end: float = 0.786,
    ) -> dict[str, float]:
        """Return the OTE retracement zone.

        For a *bullish* OTE the zone is a retracement down from swing high.
        For a *bearish* OTE the zone is a retracement up from swing low.
        """
        rng = swing_high - swing_low
        if direction == "bullish":
            top = swing_high - rng * fib_start
            bottom = swing_high - rng * fib_end
        else:
            bottom = swing_low + rng * fib_start
            top = swing_low + rng * fib_end
        return {
            "top": float(max(top, bottom)),
            "bottom": float(min(top, bottom)),
            "midpoint": float((top + bottom) / 2),
        }

    # --------------------------------------------------------------------- #
    #  Inducement / Liquidity sweep                                           #
    # --------------------------------------------------------------------- #
    @staticmethod
    def detect_liquidity_sweep(
        df: pd.DataFrame,
        level: float,
        direction: str,
        tolerance_pips: float = 2.0,
    ) -> list[dict[str, Any]]:
        """Detect candles that sweep beyond a level and close back.

        Parameters
        ----------
        direction : str
            ``"above"`` – sweep above the level (wick above, close below).
            ``"below"`` – sweep below the level (wick below, close above).
        """
        sweeps: list[dict[str, Any]] = []
        tol = tolerance_pips * 0.0001  # rough pip -> price

        for i in range(len(df)):
            c = df.iloc[i]
            if direction == "above":
                if c["high"] > level + tol and c["close"] < level:
                    sweeps.append(
                        {
                            "time": df.index[i],
                            "index": i,
                            "wick": float(c["high"]),
                            "close": float(c["close"]),
                            "level": level,
                            "direction": "above",
                        }
                    )
            elif direction == "below":
                if c["low"] < level - tol and c["close"] > level:
                    sweeps.append(
                        {
                            "time": df.index[i],
                            "index": i,
                            "wick": float(c["low"]),
                            "close": float(c["close"]),
                            "level": level,
                            "direction": "below",
                        }
                    )
        return sweeps

    # --------------------------------------------------------------------- #
    #  Consequent Encroachment (CE) - 50 % of FVG                            #
    # --------------------------------------------------------------------- #
    @staticmethod
    def fvg_ce(fvg: dict[str, Any]) -> float:
        """Return the 50 % Consequent Encroachment level of an FVG."""
        return (fvg["top"] + fvg["bottom"]) / 2.0

    # --------------------------------------------------------------------- #
    #  Risk-Reward helpers                                                    #
    # --------------------------------------------------------------------- #
    @staticmethod
    def calc_take_profit(
        entry: float, stop_loss: float, rr_ratio: float, direction: str
    ) -> float:
        """Calculate take-profit price for a given Risk:Reward ratio."""
        risk = abs(entry - stop_loss)
        if direction == "long":
            return entry + risk * rr_ratio
        return entry - risk * rr_ratio

    @staticmethod
    def calc_breakeven_level(
        entry: float,
        stop_loss: float,
        direction: str,
        rr_trigger: float = 1.0,
    ) -> float:
        """Return the price at which SL should move to breakeven.

        ``rr_trigger`` is the R-multiple that must be reached to trigger BE.
        """
        risk = abs(entry - stop_loss)
        if direction == "long":
            return entry + risk * rr_trigger
        return entry - risk * rr_trigger

    # --------------------------------------------------------------------- #
    #  Session / time-window helpers (all times in PKT)                       #
    # --------------------------------------------------------------------- #
    @staticmethod
    def _to_pkt(dt: datetime) -> datetime:
        """Convert a datetime to PKT."""
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(PKT)

    @staticmethod
    def in_session(dt: datetime, session: str) -> bool:
        """Check if *dt* (UTC or PKT) falls within a named session (PKT hours).

        Sessions (PKT):
        - ``"asian"``   : 00:00 - 09:00
        - ``"london"``  : 12:00 - 17:00
        - ``"new_york"``: 17:00 - 22:00
        - ``"overlap"`` : 17:00 - 20:00
        """
        pkt_time = BaseStrategy._to_pkt(dt).time()
        sessions = {
            "asian": (time(0, 0), time(9, 0)),
            "london": (time(12, 0), time(17, 0)),
            "new_york": (time(17, 0), time(22, 0)),
            "overlap": (time(17, 0), time(20, 0)),
        }
        if session not in sessions:
            return False
        start, end = sessions[session]
        if start <= end:
            return start <= pkt_time < end
        return pkt_time >= start or pkt_time < end

    @staticmethod
    def get_session_label(dt: datetime) -> str:
        """Return the session label for a given datetime."""
        for s in ("overlap", "london", "new_york", "asian"):
            if BaseStrategy.in_session(dt, s):
                return s
        return "off_session"

    # --------------------------------------------------------------------- #
    #  Asian-range helpers                                                    #
    # --------------------------------------------------------------------- #
    @staticmethod
    def classify_asian_range(
        asian_high: float,
        asian_low: float,
        atr_14: float,
        tight_threshold: float = 0.4,
        wide_threshold: float = 0.75,
    ) -> str:
        """Classify Asian range relative to ATR.

        Returns ``"tight"``, ``"normal"``, or ``"wide"``.
        """
        if atr_14 == 0:
            return "normal"
        ratio = (asian_high - asian_low) / atr_14
        if ratio <= tight_threshold:
            return "tight"
        if ratio >= wide_threshold:
            return "wide"
        return "normal"

    @staticmethod
    def compute_atr(df: pd.DataFrame, period: int = 14) -> pd.Series:
        """Compute Average True Range."""
        high = df["high"]
        low = df["low"]
        close = df["close"]
        prev_close = close.shift(1)
        tr = pd.concat(
            [high - low, (high - prev_close).abs(), (low - prev_close).abs()],
            axis=1,
        ).max(axis=1)
        return tr.rolling(window=period, min_periods=1).mean()

    # --------------------------------------------------------------------- #
    #  Convenience: slice DataFrame to a time window (PKT)                    #
    # --------------------------------------------------------------------- #
    @staticmethod
    def slice_session(
        df: pd.DataFrame, start_hour: int, end_hour: int
    ) -> pd.DataFrame:
        """Filter DataFrame rows whose PKT hour is in [start_hour, end_hour)."""
        pkt_index = df.index.tz_convert(PKT) if df.index.tz is not None else df.index
        mask = (pkt_index.hour >= start_hour) & (pkt_index.hour < end_hour)
        return df.loc[mask]

    # --------------------------------------------------------------------- #
    #  HTF bias helper                                                        #
    # --------------------------------------------------------------------- #
    @staticmethod
    def determine_htf_bias(
        df: pd.DataFrame, lookback: int = 20
    ) -> str:
        """Simple HTF bias from recent swing structure.

        Returns ``"bullish"``, ``"bearish"``, or ``"neutral"``.
        """
        if len(df) < lookback:
            return "neutral"
        recent = df.iloc[-lookback:]
        swing_highs = BaseStrategy.find_swing_highs(recent, left=2, right=2)
        swing_lows = BaseStrategy.find_swing_lows(recent, left=2, right=2)

        sh_prices = recent.loc[swing_highs, "high"]
        sl_prices = recent.loc[swing_lows, "low"]

        if len(sh_prices) >= 2 and len(sl_prices) >= 2:
            hh = sh_prices.iloc[-1] > sh_prices.iloc[-2]
            hl = sl_prices.iloc[-1] > sl_prices.iloc[-2]
            lh = sh_prices.iloc[-1] < sh_prices.iloc[-2]
            ll = sl_prices.iloc[-1] < sl_prices.iloc[-2]
            if hh and hl:
                return "bullish"
            if lh and ll:
                return "bearish"
        return "neutral"

    # --------------------------------------------------------------------- #
    #  Mitigation check - has an OB/FVG been touched?                         #
    # --------------------------------------------------------------------- #
    @staticmethod
    def zone_mitigated(
        df: pd.DataFrame,
        zone_top: float,
        zone_bottom: float,
        after_index: int,
    ) -> bool:
        """Return True if price has traded through the zone after a given bar index."""
        if after_index >= len(df):
            return False
        subset = df.iloc[after_index:]
        return bool(
            ((subset["low"] <= zone_top) & (subset["high"] >= zone_bottom)).any()
        )

    # --------------------------------------------------------------------- #
    #  Exit-time resolver                                                     #
    # --------------------------------------------------------------------- #
    @staticmethod
    def resolve_exit(
        df: pd.DataFrame,
        entry_index: int,
        entry_price: float,
        stop_loss: float,
        take_profit: float,
        direction: str,
        max_bars: int = 500,
        breakeven_rr: float | None = None,
    ) -> tuple[datetime | None, float]:
        """Walk forward from entry and find exit bar.

        Returns ``(exit_time, exit_price)``.  If neither SL nor TP is hit
        within *max_bars*, the last bar is used as forced exit.

        When ``breakeven_rr`` is set, the stop-loss is moved to entry once
        price reaches that R-multiple.
        """
        sl = stop_loss
        for i in range(entry_index + 1, min(entry_index + max_bars, len(df))):
            candle = df.iloc[i]

            # Optional breakeven adjustment
            if breakeven_rr is not None:
                be_level = BaseStrategy.calc_breakeven_level(
                    entry_price, stop_loss, direction, breakeven_rr
                )
                if direction == "long" and candle["high"] >= be_level:
                    sl = entry_price
                elif direction == "short" and candle["low"] <= be_level:
                    sl = entry_price

            if direction == "long":
                if candle["low"] <= sl:
                    return df.index[i], sl
                if candle["high"] >= take_profit:
                    return df.index[i], take_profit
            else:
                if candle["high"] >= sl:
                    return df.index[i], sl
                if candle["low"] <= take_profit:
                    return df.index[i], take_profit

        # Forced exit at last available bar
        last_idx = min(entry_index + max_bars, len(df)) - 1
        return df.index[last_idx], float(df.iloc[last_idx]["close"])
