"""
data_loader — OHLCV CSV data loader with multi-format detection, resampling,
session labelling, SMC/ICT daily level computation, and Asian-session regime
classification.

Anti-lookahead guarantees
-------------------------
Every higher-timeframe value that is merged onto a lower-timeframe DataFrame
is shifted forward by one bar on the higher timeframe **before** the merge.
This ensures that at any given 1-minute bar you only see information that was
already finalised in the past.
"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Dict, Literal, Optional, Union

import numpy as np
import pandas as pd

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

PKT = "Asia/Karachi"  # UTC+5
NY = "America/New_York"

# Session boundaries in PKT hours (24-h clock)
ASIAN_START_PKT = 5   # 05:00 PKT
ASIAN_END_PKT = 12    # 12:00 PKT
LONDON_START_PKT = 12  # 12:00 PKT
LONDON_END_PKT = 15   # 15:00 PKT  (overlap zone)
NY_START_PKT = 17     # 17:00 PKT
NY_END_PKT = 21       # 21:00 PKT

SUPPORTED_TIMEFRAMES = ("3min", "5min", "15min", "1h", "4h", "1D")

# ADR look-back
ADR_PERIOD = 14

# Asian regime threshold: if asian_range / ADR < this → "Tight Range"
ASIAN_TIGHT_RATIO = 0.35


# ---------------------------------------------------------------------------
# Format detection helpers
# ---------------------------------------------------------------------------

_COLUMN_MAPS: Dict[str, Dict[str, str]] = {
    "mt5": {
        "date": "date",
        "time": "time",
        "open": "open",
        "high": "high",
        "low": "low",
        "close": "close",
        "tick_volume": "volume",
        "tickvol": "volume",
        "volume": "volume",
        "real_volume": "real_volume",
    },
    "dukascopy": {
        "gmt time": "datetime",
        "local time": "datetime",
        "timestamp": "datetime",
        "open": "open",
        "high": "high",
        "low": "low",
        "close": "close",
        "volume": "volume",
    },
    "tradingview": {
        "time": "datetime",
        "open": "open",
        "high": "high",
        "low": "low",
        "close": "close",
        "volume": "volume",
    },
    "binance": {
        "open_time": "datetime",
        "open time": "datetime",
        "open": "open",
        "high": "high",
        "low": "low",
        "close": "close",
        "volume": "volume",
        "close_time": "close_time",
        "close time": "close_time",
        "quote_asset_volume": "quote_volume",
        "quote asset volume": "quote_volume",
        "number_of_trades": "num_trades",
        "number of trades": "num_trades",
    },
}


def _normalise_columns(df: pd.DataFrame) -> tuple[pd.DataFrame, str]:
    """Return *(df_with_renamed_cols, detected_format_name)*.

    The function inspects the raw column names (lowered, stripped) and matches
    them to known CSV layouts.  Columns are renamed to a canonical set:
    ``datetime | date | time | open | high | low | close | volume``.
    """
    raw_cols = {c.strip().strip("<>").lower(): c for c in df.columns}

    # --- MT5: typically has separate 'date' + 'time' columns ----------------
    if "date" in raw_cols and "time" in raw_cols and "open" in raw_cols:
        rename = {}
        for norm, orig in raw_cols.items():
            mapped = _COLUMN_MAPS["mt5"].get(norm)
            if mapped:
                rename[orig] = mapped
        return df.rename(columns=rename), "mt5"

    # --- Dukascopy: 'Gmt time' or 'Local time' -----------------------------
    for key in ("gmt time", "local time"):
        if key in raw_cols:
            rename = {}
            for norm, orig in raw_cols.items():
                mapped = _COLUMN_MAPS["dukascopy"].get(norm)
                if mapped:
                    rename[orig] = mapped
            return df.rename(columns=rename), "dukascopy"

    # --- Binance: 'open_time' or 'open time' + epoch ms --------------------
    for key in ("open_time", "open time"):
        if key in raw_cols:
            rename = {}
            for norm, orig in raw_cols.items():
                mapped = _COLUMN_MAPS["binance"].get(norm)
                if mapped:
                    rename[orig] = mapped
            return df.rename(columns=rename), "binance"

    # --- TradingView: single 'time' column + OHLCV -------------------------
    if "time" in raw_cols and "open" in raw_cols:
        rename = {}
        for norm, orig in raw_cols.items():
            mapped = _COLUMN_MAPS["tradingview"].get(norm)
            if mapped:
                rename[orig] = mapped
        return df.rename(columns=rename), "tradingview"

    # --- Fallback: try to find OHLCV anyway ---------------------------------
    rename = {}
    for norm, orig in raw_cols.items():
        if norm in ("open", "high", "low", "close", "volume"):
            rename[orig] = norm
    if len(rename) >= 4:
        # Look for a plausible datetime column
        for candidate in ("datetime", "timestamp", "date", "time"):
            if candidate in raw_cols:
                rename[raw_cols[candidate]] = "datetime"
                break
        return df.rename(columns=rename), "generic"

    raise ValueError(
        f"Unable to auto-detect CSV format.  Columns found: {list(df.columns)}"
    )


def _parse_datetime_index(
    df: pd.DataFrame, fmt: str, timezone: str
) -> pd.DataFrame:
    """Create a proper ``DatetimeIndex`` named *datetime* from the detected
    format and localise / convert to *timezone*."""

    if fmt == "mt5":
        # Merge 'date' + 'time' → single datetime string
        dt_str = df["date"].astype(str) + " " + df["time"].astype(str)
        # MT5 exports: 2024.01.02  00:00  or  2024.01.02  00:00:00
        for pattern in ("%Y.%m.%d %H:%M:%S", "%Y.%m.%d %H:%M",
                        "%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M",
                        "%Y/%m/%d %H:%M:%S", "%Y/%m/%d %H:%M"):
            try:
                dt_parsed = pd.to_datetime(dt_str, format=pattern)
                break
            except (ValueError, TypeError):
                continue
        else:
            dt_parsed = pd.to_datetime(dt_str, infer_datetime_format=True)
        df = df.drop(columns=["date", "time"], errors="ignore")
        df["datetime"] = dt_parsed

    elif fmt == "dukascopy":
        # Dukascopy: "01.02.2024 00:00:00.000" or similar
        raw = df["datetime"].astype(str)
        for pattern in ("%d.%m.%Y %H:%M:%S.%f", "%d.%m.%Y %H:%M:%S",
                        "%Y-%m-%d %H:%M:%S", "%Y.%m.%d %H:%M:%S"):
            try:
                dt_parsed = pd.to_datetime(raw, format=pattern)
                break
            except (ValueError, TypeError):
                continue
        else:
            dt_parsed = pd.to_datetime(raw, infer_datetime_format=True)
        df["datetime"] = dt_parsed

    elif fmt == "binance":
        raw = df["datetime"]
        # Epoch milliseconds (int / float) or ISO string
        if pd.api.types.is_numeric_dtype(raw):
            df["datetime"] = pd.to_datetime(raw, unit="ms", utc=True)
        else:
            df["datetime"] = pd.to_datetime(raw, utc=True)

    elif fmt == "tradingview":
        raw = df["datetime"]
        if pd.api.types.is_numeric_dtype(raw):
            # TradingView sometimes exports Unix seconds
            df["datetime"] = pd.to_datetime(raw, unit="s", utc=True)
        else:
            df["datetime"] = pd.to_datetime(raw)

    else:
        # generic
        df["datetime"] = pd.to_datetime(df["datetime"])

    # ----- Timezone handling ------------------------------------------------
    dt = df["datetime"]
    if dt.dt.tz is None:
        # Assume UTC for tz-naive data
        dt = dt.dt.tz_localize("UTC")
    dt = dt.dt.tz_convert(timezone)
    df["datetime"] = dt

    df = df.set_index("datetime").sort_index()
    df.index.name = "datetime"
    return df


# ---------------------------------------------------------------------------
# DataLoader
# ---------------------------------------------------------------------------

class DataLoader:
    """Production-grade OHLCV data loader with resampling, session labelling,
    SMC/ICT daily level computation, and Asian regime classification.

    Parameters
    ----------
    default_timezone : str
        IANA timezone string used when no explicit timezone is passed to
        individual methods.  Defaults to ``'Asia/Karachi'`` (PKT, UTC+5).
    """

    def __init__(self, default_timezone: str = PKT) -> None:
        self.default_timezone = default_timezone

    # ------------------------------------------------------------------
    # 1. CSV loading
    # ------------------------------------------------------------------

    def load_csv(
        self,
        filepath: Union[str, Path],
        timezone: Optional[str] = None,
    ) -> pd.DataFrame:
        """Load a 1-minute OHLCV CSV file and return a clean DataFrame.

        Parameters
        ----------
        filepath : str | Path
            Path to the CSV file.
        timezone : str, optional
            Target IANA timezone.  Falls back to ``self.default_timezone``.

        Returns
        -------
        pd.DataFrame
            DatetimeIndex (tz-aware) with columns
            ``open, high, low, close, volume`` and possibly extras kept from
            the source.

        Raises
        ------
        FileNotFoundError
            If *filepath* does not exist.
        ValueError
            If the CSV format cannot be detected.
        """
        filepath = Path(filepath)
        if not filepath.exists():
            raise FileNotFoundError(f"CSV file not found: {filepath}")

        tz = timezone or self.default_timezone
        if tz.upper() in ("PKT", "UTC+5"):
            tz = PKT
        elif tz.upper() in ("NY", "EST", "EDT"):
            tz = NY

        # Read with flexible separator (comma or tab)
        df = pd.read_csv(filepath, sep=r"[,\t;]", engine="python")

        # Strip whitespace from column names
        df.columns = [c.strip() for c in df.columns]

        # Detect format and normalise column names
        df, fmt = _normalise_columns(df)

        # Parse datetime and set as index
        df = _parse_datetime_index(df, fmt, tz)

        # Ensure OHLCV columns are numeric
        for col in ("open", "high", "low", "close", "volume"):
            if col in df.columns:
                df[col] = pd.to_numeric(df[col], errors="coerce")

        # Drop rows where OHLC are all NaN
        ohlc = ["open", "high", "low", "close"]
        df = df.dropna(subset=[c for c in ohlc if c in df.columns], how="all")

        # Fill missing volume with 0
        if "volume" in df.columns:
            df["volume"] = df["volume"].fillna(0).astype(np.float64)

        # Remove exact duplicate indices (keep first)
        df = df[~df.index.duplicated(keep="first")]

        return df

    # ------------------------------------------------------------------
    # 2. Resampling
    # ------------------------------------------------------------------

    @staticmethod
    def resample(df_1m: pd.DataFrame, timeframe: str) -> pd.DataFrame:
        """Resample 1-minute OHLCV data to a higher timeframe.

        Parameters
        ----------
        df_1m : pd.DataFrame
            1-minute OHLCV DataFrame with DatetimeIndex.
        timeframe : str
            Pandas-compatible offset alias: ``'3min'``, ``'5min'``,
            ``'15min'``, ``'1h'``, ``'4h'``, ``'1D'``.

        Returns
        -------
        pd.DataFrame
            Resampled OHLCV DataFrame.
        """
        agg_map = {
            "open": "first",
            "high": "max",
            "low": "min",
            "close": "last",
        }
        if "volume" in df_1m.columns:
            agg_map["volume"] = "sum"

        resampled = (
            df_1m
            .resample(timeframe, label="left", closed="left")
            .agg(agg_map)
            .dropna(subset=["open"])
        )
        return resampled

    def get_all_timeframes(
        self, df_1m: pd.DataFrame
    ) -> Dict[str, pd.DataFrame]:
        """Return a dict mapping timeframe labels to resampled DataFrames.

        Keys: ``'1m'``, ``'3m'``, ``'5m'``, ``'15m'``, ``'1h'``, ``'4h'``,
        ``'1d'``.

        **Anti-lookahead**: the returned higher-TF frames are **not** shifted.
        Shifting is applied only when you merge a higher TF onto a lower TF
        via helper methods such as ``merge_htf_onto_ltf``.
        """
        result: Dict[str, pd.DataFrame] = {"1m": df_1m.copy()}
        label_to_offset = {
            "3m": "3min",
            "5m": "5min",
            "15m": "15min",
            "1h": "1h",
            "4h": "4h",
            "1d": "1D",
        }
        for label, offset in label_to_offset.items():
            result[label] = self.resample(df_1m, offset)
        return result

    # ------------------------------------------------------------------
    # Anti-lookahead merge helper
    # ------------------------------------------------------------------

    @staticmethod
    def merge_htf_onto_ltf(
        df_ltf: pd.DataFrame,
        df_htf: pd.DataFrame,
        htf_columns: list[str],
        suffix: str = "",
    ) -> pd.DataFrame:
        """Merge higher-timeframe columns onto a lower-timeframe DataFrame
        **with strict anti-lookahead protection**.

        The higher-TF DataFrame is shifted forward by **one bar** before
        a forward-fill merge so that at any lower-TF bar only fully
        completed higher-TF information is visible.

        Parameters
        ----------
        df_ltf : pd.DataFrame
            Lower-timeframe DataFrame (e.g. 1 m) with DatetimeIndex.
        df_htf : pd.DataFrame
            Higher-timeframe DataFrame with DatetimeIndex.
        htf_columns : list[str]
            Column names to take from the HTF frame.
        suffix : str
            Suffix appended to merged column names to avoid clashes.

        Returns
        -------
        pd.DataFrame
            Copy of *df_ltf* with the requested HTF columns merged in.
        """
        htf_subset = df_htf[htf_columns].copy()

        # >>> ANTI-LOOKAHEAD: shift forward by 1 bar on the HTF <<<
        htf_subset = htf_subset.shift(1)

        # Rename with suffix
        if suffix:
            htf_subset = htf_subset.rename(
                columns={c: f"{c}{suffix}" for c in htf_columns}
            )

        # Forward-fill merge (asof) on the datetime index
        merged = pd.merge_asof(
            df_ltf.copy(),
            htf_subset,
            left_index=True,
            right_index=True,
            direction="backward",
        )
        return merged

    # ------------------------------------------------------------------
    # 3. Session labels
    # ------------------------------------------------------------------

    def compute_session_labels(
        self, df: pd.DataFrame, timezone: Optional[str] = None
    ) -> pd.DataFrame:
        """Add a ``session`` column labelling each bar as *Asian*, *London*,
        *NY*, or *Off-Session*.

        Session windows (in PKT / UTC+5):
        - **Asian** : 05:00 – 12:00
        - **London**: 12:00 – 15:00
        - **NY**    : 17:00 – 21:00

        Parameters
        ----------
        df : pd.DataFrame
            OHLCV DataFrame with tz-aware DatetimeIndex.
        timezone : str, optional
            If provided, convert the index to this timezone before labelling.
            Default uses ``self.default_timezone`` (PKT).

        Returns
        -------
        pd.DataFrame
            Copy of the input with an added ``session`` column.
        """
        out = df.copy()
        tz = timezone or self.default_timezone
        if tz.upper() in ("PKT", "UTC+5"):
            tz = PKT
        elif tz.upper() in ("NY", "EST", "EDT"):
            tz = NY

        # Work in PKT for session determination
        pkt_index = out.index.tz_convert(PKT)
        hour = pkt_index.hour

        conditions = [
            (hour >= ASIAN_START_PKT) & (hour < ASIAN_END_PKT),
            (hour >= LONDON_START_PKT) & (hour < LONDON_END_PKT),
            (hour >= NY_START_PKT) & (hour < NY_END_PKT),
        ]
        choices = ["Asian", "London", "NY"]
        out["session"] = np.select(conditions, choices, default="Off-Session")

        return out

    # ------------------------------------------------------------------
    # 4. Daily SMC / ICT levels
    # ------------------------------------------------------------------

    def compute_daily_levels(
        self, df_1m: pd.DataFrame
    ) -> pd.DataFrame:
        """Compute key SMC / ICT daily reference levels from 1-minute data.

        Computed columns (all **anti-lookahead safe** — values on a given
        date reflect the *previous* day / week):

        - ``PDH`` / ``PDL``: Previous Day High / Low
        - ``PWH`` / ``PWL``: Previous Week High / Low
        - ``asian_high`` / ``asian_low``: Previous day's Asian-session
          High / Low (05:00–12:00 PKT)
        - ``ADR_14``: 14-day Average Daily Range

        Parameters
        ----------
        df_1m : pd.DataFrame
            1-minute OHLCV DataFrame with tz-aware DatetimeIndex.

        Returns
        -------
        pd.DataFrame
            One row per trading day (DatetimeIndex, date-only) with the
            level columns listed above.
        """
        # Convert to PKT for consistent day boundaries
        pkt = df_1m.copy()
        pkt.index = pkt.index.tz_convert(PKT)

        # --- Daily high / low -----------------------------------------------
        daily = pkt.resample("1D").agg({"high": "max", "low": "min"}).dropna()
        daily = daily.rename(columns={"high": "day_high", "low": "day_low"})

        # ANTI-LOOKAHEAD: shift by 1 day
        daily["PDH"] = daily["day_high"].shift(1)
        daily["PDL"] = daily["day_low"].shift(1)

        # --- Weekly high / low ----------------------------------------------
        weekly = pkt.resample("W-FRI").agg({"high": "max", "low": "min"}).dropna()
        weekly = weekly.rename(columns={"high": "week_high", "low": "week_low"})

        # ANTI-LOOKAHEAD: shift by 1 week
        weekly["PWH"] = weekly["week_high"].shift(1)
        weekly["PWL"] = weekly["week_low"].shift(1)

        # Forward-fill weekly onto daily
        weekly_on_daily = (
            weekly[["PWH", "PWL"]]
            .reindex(daily.index, method="ffill")
        )
        daily = daily.join(weekly_on_daily)

        # --- Asian session high / low per day --------------------------------
        pkt_hour = pkt.index.hour
        asian_mask = (pkt_hour >= ASIAN_START_PKT) & (pkt_hour < ASIAN_END_PKT)
        asian_bars = pkt.loc[asian_mask]

        asian_daily = asian_bars.resample("1D").agg(
            {"high": "max", "low": "min"}
        ).dropna()
        asian_daily = asian_daily.rename(
            columns={"high": "asian_high_raw", "low": "asian_low_raw"}
        )

        # ANTI-LOOKAHEAD: today we can only see yesterday's Asian session
        asian_daily["asian_high"] = asian_daily["asian_high_raw"].shift(1)
        asian_daily["asian_low"] = asian_daily["asian_low_raw"].shift(1)

        daily = daily.join(asian_daily[["asian_high", "asian_low"]])

        # --- 14-day ADR -----------------------------------------------------
        daily["daily_range"] = daily["day_high"] - daily["day_low"]
        # ANTI-LOOKAHEAD: rolling window over previous 14 completed days
        daily["ADR_14"] = (
            daily["daily_range"]
            .shift(1)
            .rolling(window=ADR_PERIOD, min_periods=1)
            .mean()
        )

        # Clean up helper columns
        daily = daily.drop(
            columns=["day_high", "day_low", "daily_range"], errors="ignore"
        )

        return daily

    # ------------------------------------------------------------------
    # 5. Asian regime classification
    # ------------------------------------------------------------------

    @staticmethod
    def classify_asian_regime(
        df_daily_levels: pd.DataFrame,
        threshold: float = ASIAN_TIGHT_RATIO,
    ) -> pd.DataFrame:
        """Classify each day's Asian session as *Tight Range* or
        *One-Way Trend* based on the ratio of the Asian range to the
        14-day ADR.

        Parameters
        ----------
        df_daily_levels : pd.DataFrame
            Output of ``compute_daily_levels`` containing at least
            ``asian_high``, ``asian_low``, and ``ADR_14``.
        threshold : float
            Ratio below which the Asian session is labelled "Tight Range".
            Default is ``0.35`` (35 % of ADR).

        Returns
        -------
        pd.DataFrame
            Copy of the input with added columns:

            - ``asian_range``: absolute Asian High − Asian Low
            - ``asian_adr_ratio``: ``asian_range / ADR_14``
            - ``asian_regime``: ``'Tight Range'`` or ``'One-Way Trend'``
        """
        out = df_daily_levels.copy()

        out["asian_range"] = (out["asian_high"] - out["asian_low"]).abs()
        out["asian_adr_ratio"] = np.where(
            out["ADR_14"] > 0,
            out["asian_range"] / out["ADR_14"],
            np.nan,
        )
        out["asian_regime"] = np.where(
            out["asian_adr_ratio"] < threshold,
            "Tight Range",
            "One-Way Trend",
        )

        return out

    # ------------------------------------------------------------------
    # Convenience: full pipeline
    # ------------------------------------------------------------------

    def run_pipeline(
        self,
        filepath: Union[str, Path],
        timezone: Optional[str] = None,
    ) -> Dict[str, pd.DataFrame]:
        """Execute the entire loading → resampling → enrichment pipeline.

        Returns
        -------
        dict
            ``timeframes``  — dict[str, DataFrame] from ``get_all_timeframes``
            ``sessions``    — 1 m DataFrame with ``session`` column
            ``daily_levels``— daily reference levels
            ``regime``      — daily levels + Asian regime classification
        """
        df_1m = self.load_csv(filepath, timezone=timezone)
        timeframes = self.get_all_timeframes(df_1m)
        sessions = self.compute_session_labels(df_1m)
        daily_levels = self.compute_daily_levels(df_1m)
        regime = self.classify_asian_regime(daily_levels)

        return {
            "timeframes": timeframes,
            "sessions": sessions,
            "daily_levels": daily_levels,
            "regime": regime,
        }
