"""
trendline_engine.py
===================
Swing high/low pivot trendline detection and signal generation.

Signal types
------------
  ★  break  – candle close crosses the trendline
  ☆  bounce – candle touches trendline and reverses

Entry point
-----------
    from trendline_engine import analyze
    result = analyze(df)   # df has columns: open high low close volume
"""

from __future__ import annotations

import warnings
import numpy as np
import pandas as pd

try:
    from scipy.signal import argrelmax, argrelmin
    _HAS_SCIPY = True
except ImportError:
    _HAS_SCIPY = False
    warnings.warn("scipy not installed – using rolling-window fallback.", stacklevel=1)

# Tolerance for bounce detection (0.1 % of price)
BOUNCE_TOL: float = 0.001
PIVOT_ORDER: int = 5


# ─── Pivot detection (reused from ICT bot/market_structure.py) ────────────────

def _find_pivots(df: pd.DataFrame, n: int = PIVOT_ORDER) -> pd.DataFrame:
    df = df.copy()
    high = df["high"].values
    low  = df["low"].values

    if not _HAS_SCIPY:
        win = max(int(2 * n + 1), 3)
        roll_high = df["high"].rolling(win, center=True, min_periods=n + 1).max()
        roll_low  = df["low"].rolling(win,  center=True, min_periods=n + 1).min()
        df["pivot_high"] = np.where(df["high"].values == roll_high.values, df["high"].values, np.nan)
        df["pivot_low"]  = np.where(df["low"].values  == roll_low.values,  df["low"].values,  np.nan)
        return df

    ph_idx = argrelmax(high, order=n)[0]
    pl_idx = argrelmin(low,  order=n)[0]

    df["pivot_high"] = np.nan
    df["pivot_low"]  = np.nan
    df.iloc[ph_idx, df.columns.get_loc("pivot_high")] = high[ph_idx]
    df.iloc[pl_idx, df.columns.get_loc("pivot_low")]  = low[pl_idx]
    return df


# ─── Trendline fitting ─────────────────────────────────────────────────────────

def _fit_line(x1: int, y1: float, x2: int, y2: float):
    """Return (slope, intercept) of line through two points."""
    if x2 == x1:
        return 0.0, y1
    slope = (y2 - y1) / (x2 - x1)
    intercept = y1 - slope * x1
    return slope, intercept


def _line_value(slope: float, intercept: float, x: int) -> float:
    return slope * x + intercept


def _extract_trendlines(df: pd.DataFrame):
    """
    Build the most recent uptrend line (last 2 pivot lows) and
    downtrend line (last 2 pivot highs).

    Returns list of trendline dicts:
        { kind: "uptrend"|"downtrend", x1, y1, x2, y2, slope, intercept }
    """
    ph = df["pivot_high"].dropna()
    pl = df["pivot_low"].dropna()

    lines = []

    # Uptrend line: last 2 swing lows
    if len(pl) >= 2:
        idx1, idx2 = int(df.index.get_loc(pl.index[-2])), int(df.index.get_loc(pl.index[-1]))
        y1, y2 = float(pl.iloc[-2]), float(pl.iloc[-1])
        slope, intercept = _fit_line(idx1, y1, idx2, y2)
        lines.append({
            "kind": "uptrend",
            "x1": idx1, "y1": y1,
            "x2": idx2, "y2": y2,
            "x1_ts": str(pl.index[-2]),
            "x2_ts": str(pl.index[-1]),
            "slope": slope, "intercept": intercept,
        })

    # Downtrend line: last 2 swing highs
    if len(ph) >= 2:
        idx1, idx2 = int(df.index.get_loc(ph.index[-2])), int(df.index.get_loc(ph.index[-1]))
        y1, y2 = float(ph.iloc[-2]), float(ph.iloc[-1])
        slope, intercept = _fit_line(idx1, y1, idx2, y2)
        lines.append({
            "kind": "downtrend",
            "x1": idx1, "y1": y1,
            "x2": idx2, "y2": y2,
            "x1_ts": str(ph.index[-2]),
            "x2_ts": str(ph.index[-1]),
            "slope": slope, "intercept": intercept,
        })

    return lines


# ─── Signal detection ──────────────────────────────────────────────────────────

def _detect_signals(df: pd.DataFrame, trendlines: list[dict]) -> list[dict]:
    signals = []
    closes = df["close"].values
    highs  = df["high"].values
    lows   = df["low"].values
    opens  = df["open"].values
    timestamps = [str(ts) for ts in df.index]

    for tl in trendlines:
        slope     = tl["slope"]
        intercept = tl["intercept"]
        kind      = tl["kind"]  # "uptrend" | "downtrend"

        # Only scan bars after the second pivot point
        start_bar = tl["x2"] + 1

        for i in range(start_bar, len(df)):
            line_val = _line_value(slope, intercept, i)
            prev_val = _line_value(slope, intercept, i - 1)
            c  = closes[i]
            c_prev = closes[i - 1]
            h  = highs[i]
            lo = lows[i]
            o  = opens[i]

            if kind == "uptrend":
                # Break BUY ★: close crosses above uptrend line
                if c > line_val and c_prev < prev_val:
                    signals.append({
                        "bar": i,
                        "timestamp": timestamps[i],
                        "direction": "BUY",
                        "signal_type": "break",
                        "star": "★",
                        "price": round(c, 6),
                        "trendline_kind": kind,
                        "trendline_value": round(line_val, 6),
                    })
                # Bounce BUY ☆: low touches line + bullish candle
                elif abs(lo - line_val) / max(line_val, 1e-9) <= BOUNCE_TOL and c > o:
                    signals.append({
                        "bar": i,
                        "timestamp": timestamps[i],
                        "direction": "BUY",
                        "signal_type": "bounce",
                        "star": "☆",
                        "price": round(c, 6),
                        "trendline_kind": kind,
                        "trendline_value": round(line_val, 6),
                    })

            elif kind == "downtrend":
                # Break SELL ★: close crosses below downtrend line
                if c < line_val and c_prev > prev_val:
                    signals.append({
                        "bar": i,
                        "timestamp": timestamps[i],
                        "direction": "SELL",
                        "signal_type": "break",
                        "star": "★",
                        "price": round(c, 6),
                        "trendline_kind": kind,
                        "trendline_value": round(line_val, 6),
                    })
                # Bounce SELL ☆: high touches line + bearish candle
                elif abs(h - line_val) / max(line_val, 1e-9) <= BOUNCE_TOL and c < o:
                    signals.append({
                        "bar": i,
                        "timestamp": timestamps[i],
                        "direction": "SELL",
                        "signal_type": "bounce",
                        "star": "☆",
                        "price": round(c, 6),
                        "trendline_kind": kind,
                        "trendline_value": round(line_val, 6),
                    })

    # Sort by bar index descending (newest first)
    signals.sort(key=lambda s: s["bar"], reverse=True)
    return signals


# ─── Candle serialization ──────────────────────────────────────────────────────

def _serialize_candles(df: pd.DataFrame) -> list[dict]:
    out = []
    for ts, row in df.iterrows():
        out.append({
            "time": str(ts),
            "open":  round(float(row["open"]),  6),
            "high":  round(float(row["high"]),  6),
            "low":   round(float(row["low"]),   6),
            "close": round(float(row["close"]), 6),
        })
    return out


# ─── Main entry point ──────────────────────────────────────────────────────────

def analyze(df: pd.DataFrame) -> dict:
    """
    Run full trendline analysis on an OHLCV DataFrame.

    Parameters
    ----------
    df : DataFrame with DatetimeIndex and columns open/high/low/close/volume

    Returns
    -------
    dict with keys: candles, trendlines, signals
    """
    if len(df) < PIVOT_ORDER * 2 + 5:
        return {"candles": [], "trendlines": [], "signals": []}

    df = df[["open", "high", "low", "close", "volume"]].dropna().copy()
    df = _find_pivots(df, n=PIVOT_ORDER)
    trendlines = _extract_trendlines(df)
    signals    = _detect_signals(df, trendlines)
    candles    = _serialize_candles(df)

    # Serialize trendline timestamps for JSON
    tl_out = []
    for tl in trendlines:
        tl_out.append({
            "kind":   tl["kind"],
            "x1_ts":  tl["x1_ts"],
            "y1":     round(tl["y1"], 6),
            "x2_ts":  tl["x2_ts"],
            "y2":     round(tl["y2"], 6),
            "slope":  tl["slope"],
            "intercept": tl["intercept"],
        })

    return {
        "candles":    candles,
        "trendlines": tl_out,
        "signals":    signals,
    }
