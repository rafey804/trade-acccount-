"""
Generate realistic synthetic XAUUSD 1-minute OHLCV data covering 30 trading days.

Sessions (PKT / UTC+5):
  - Asian  : 05:00 – 12:00  → low volatility, tight ranges
  - London : 12:00 – 17:00  → higher volatility, liquidity sweeps
  - NY     : 17:00 – 01:00  → highest volatility, displacement moves

Output: XAUUSD_1m_sample.csv  (timestamp, open, high, low, close, volume)
"""

from __future__ import annotations

import os
import random
from pathlib import Path

import numpy as np
import pandas as pd

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------
SEED = 42
START_PRICE = 2650.0
TRADING_DAYS = 30
OUTPUT_DIR = Path(__file__).resolve().parent
OUTPUT_FILE = OUTPUT_DIR / "XAUUSD_1m_sample.csv"

# Session boundaries in PKT (UTC+5) hour
ASIAN_START = 5
ASIAN_END = 12
LONDON_START = 12
LONDON_END = 17
NY_START = 17
NY_END_NEXT_DAY = 1  # 01:00 next day

# Volatility multipliers (σ per minute, in dollars)
BASE_SIGMA = 0.12  # base std-dev of 1-min returns in $
ASIAN_VOL_MULT = 0.55
LONDON_VOL_MULT = 1.30
NY_VOL_MULT = 1.60

# Volume ranges (lots / tick proxies)
ASIAN_VOL_RANGE = (120, 600)
LONDON_VOL_RANGE = (500, 2200)
NY_VOL_RANGE = (700, 3500)
OFF_HOURS_VOL_RANGE = (50, 300)

# Daily range target bounds ($)
DAILY_RANGE_MIN = 15.0
DAILY_RANGE_MAX = 45.0

# Drift / mean-reversion strength (keeps price from wandering too far)
MEAN_REVERSION_STRENGTH = 0.0003


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _session_for_hour(hour: int) -> str:
    """Return session name for a given PKT hour (0-23)."""
    if ASIAN_START <= hour < ASIAN_END:
        return "asian"
    if LONDON_START <= hour < LONDON_END:
        return "london"
    if hour >= NY_START or hour < NY_END_NEXT_DAY:
        return "ny"
    return "off"


def _vol_mult(session: str) -> float:
    return {
        "asian": ASIAN_VOL_MULT,
        "london": LONDON_VOL_MULT,
        "ny": NY_VOL_MULT,
        "off": 0.35,
    }[session]


def _volume_range(session: str) -> tuple[int, int]:
    return {
        "asian": ASIAN_VOL_RANGE,
        "london": LONDON_VOL_RANGE,
        "ny": NY_VOL_RANGE,
        "off": OFF_HOURS_VOL_RANGE,
    }[session]


def _generate_day_minutes(
    day_date: pd.Timestamp,
    open_price: float,
    rng: np.random.Generator,
) -> tuple[list[dict], float]:
    """
    Generate 1-minute candles for a single trading day (00:00 – 23:59 PKT).
    Returns (list_of_rows, closing_price_of_last_candle).
    """
    rows: list[dict] = []

    # Pre-compute a daily bias: slight trend direction for the day
    daily_bias = rng.normal(0, 0.04)  # slight directional drift per minute

    # Decide the day's approximate range (used to scale intra-day volatility)
    target_range = rng.uniform(DAILY_RANGE_MIN, DAILY_RANGE_MAX)
    range_scale = target_range / 30.0  # normalise around ~30$ midpoint

    price = open_price
    day_high = price
    day_low = price

    # Generate timestamps for every minute of the day
    timestamps = pd.date_range(
        start=day_date,
        periods=24 * 60,
        freq="min",
        tz="Asia/Karachi",
    )

    for ts in timestamps:
        hour = ts.hour
        minute = ts.minute
        session = _session_for_hour(hour)

        sigma = BASE_SIGMA * _vol_mult(session) * range_scale

        # --- Micro-structure effects ---
        # 1. London open sweep (12:00-12:15): extra spike potential
        if session == "london" and hour == LONDON_START and minute < 15:
            sigma *= 1.6

        # 2. NY open displacement (17:00-17:20): large directional candles
        if session == "ny" and hour == NY_START and minute < 20:
            sigma *= 1.8

        # 3. News-spike simulation: ~0.3 % chance of a 3x sigma candle
        if rng.random() < 0.003:
            sigma *= 3.0

        # Mean reversion toward the day's open (keeps daily range bounded)
        reversion = -MEAN_REVERSION_STRENGTH * (price - open_price)

        # Random return
        ret = rng.normal(daily_bias + reversion, sigma)
        new_price = price + ret

        # Build the candle
        candle_open = round(price, 2)
        candle_close = round(new_price, 2)

        # Wick generation: wicks extend beyond open/close
        wick_up = abs(rng.normal(0, sigma * 0.5))
        wick_down = abs(rng.normal(0, sigma * 0.5))

        candle_high = round(max(candle_open, candle_close) + wick_up, 2)
        candle_low = round(min(candle_open, candle_close) - wick_down, 2)

        # Ensure high >= open,close and low <= open,close
        candle_high = max(candle_high, candle_open, candle_close)
        candle_low = min(candle_low, candle_open, candle_close)

        # Track day extremes
        day_high = max(day_high, candle_high)
        day_low = min(day_low, candle_low)

        # Volume
        vol_lo, vol_hi = _volume_range(session)
        volume = int(rng.integers(vol_lo, vol_hi))

        # Boost volume on large candles
        body = abs(candle_close - candle_open)
        if body > sigma * 1.5:
            volume = int(volume * rng.uniform(1.4, 2.5))

        rows.append(
            {
                "timestamp": ts.strftime("%Y-%m-%d %H:%M:%S"),
                "open": candle_open,
                "high": candle_high,
                "low": candle_low,
                "close": candle_close,
                "volume": volume,
            }
        )

        price = new_price

    return rows, price


# ---------------------------------------------------------------------------
# Main generation loop
# ---------------------------------------------------------------------------

def generate() -> None:
    rng = np.random.default_rng(SEED)
    random.seed(SEED)

    # Find the first Monday on or after a reference date
    # We'll anchor to a recent period for realism
    ref = pd.Timestamp("2024-10-07", tz="Asia/Karachi")  # a Monday

    all_rows: list[dict] = []
    price = START_PRICE
    trading_days_generated = 0
    current_date = ref

    while trading_days_generated < TRADING_DAYS:
        # Skip weekends (Saturday=5, Sunday=6)
        if current_date.weekday() >= 5:
            current_date += pd.Timedelta(days=1)
            continue

        # Add a small overnight gap (random ±$0–$3)
        if trading_days_generated > 0:
            gap = rng.normal(0, 1.2)
            price += gap

        day_rows, closing_price = _generate_day_minutes(current_date, price, rng)
        all_rows.extend(day_rows)

        price = closing_price
        trading_days_generated += 1
        current_date += pd.Timedelta(days=1)

    df = pd.DataFrame(all_rows)

    # Ensure output directory exists
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    df.to_csv(OUTPUT_FILE, index=False)

    total_candles = len(df)
    first_ts = df["timestamp"].iloc[0]
    last_ts = df["timestamp"].iloc[-1]
    price_min = df["low"].min()
    price_max = df["high"].max()

    print(f"✅  Generated {total_candles:,} candles")
    print(f"    Period : {first_ts}  →  {last_ts}")
    print(f"    Price  : ${price_min:,.2f} – ${price_max:,.2f}")
    print(f"    Days   : {trading_days_generated} trading days (Mon–Fri)")
    print(f"    Saved  : {OUTPUT_FILE}")


if __name__ == "__main__":
    generate()
