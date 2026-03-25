"""
data_feed.py
============
Fetch OHLCV data from yfinance (free) or ccxt (with API key).
"""

from __future__ import annotations

import os
import warnings
from pathlib import Path

import pandas as pd

try:
    import yfinance as yf
    _HAS_YF = True
except ImportError:
    _HAS_YF = False
    warnings.warn("yfinance not installed.", stacklevel=1)

try:
    import ccxt
    _HAS_CCXT = True
except ImportError:
    _HAS_CCXT = False
    warnings.warn("ccxt not installed.", stacklevel=1)


# ── Preset symbol lists ────────────────────────────────────────────────────────

YFINANCE_SYMBOLS = [
    "AAPL", "TSLA", "SPY", "QQQ", "^GSPC",
    "BTC-USD", "ETH-USD", "SOL-USD",
    "GC=F",          # Gold futures
    "EURUSD=X",      # EUR/USD
    "GBPUSD=X",      # GBP/USD
]

CCXT_SYMBOLS = ["BTC/USDT", "ETH/USDT", "SOL/USDT", "BNB/USDT", "XRP/USDT"]

# yfinance interval → valid period combos
YF_PERIOD_MAP = {
    "1m":  "7d",
    "5m":  "60d",
    "15m": "60d",
    "1h":  "730d",
    "4h":  "730d",
    "1d":  "5y",
}

# ccxt timeframe strings (subset supported by most exchanges)
CCXT_TF_MAP = {
    "1m": "1m", "5m": "5m", "15m": "15m",
    "1h": "1h", "4h": "4h", "1d": "1d",
}


# ── Source availability ────────────────────────────────────────────────────────

def get_sources() -> list[dict]:
    ccxt_key = os.getenv("CCXT_API_KEY", "")
    ccxt_enabled = _HAS_CCXT and bool(ccxt_key)
    return [
        {
            "id": "yfinance",
            "name": "yfinance (free)",
            "enabled": _HAS_YF,
            "reason": None if _HAS_YF else "yfinance not installed",
        },
        {
            "id": "ccxt",
            "name": "CCXT (crypto)",
            "enabled": ccxt_enabled,
            "reason": None if ccxt_enabled else (
                "ccxt not installed" if not _HAS_CCXT else "Add CCXT_API_KEY to backend/.env"
            ),
        },
    ]


def get_assets(source: str) -> list[str]:
    if source == "yfinance":
        return YFINANCE_SYMBOLS
    if source == "ccxt":
        return CCXT_SYMBOLS
    return []


# ── Fetchers ───────────────────────────────────────────────────────────────────

def _normalize_df(df: pd.DataFrame) -> pd.DataFrame:
    """Ensure standard column names and DatetimeIndex."""
    df.columns = [c.lower() for c in df.columns]
    rename = {"vol": "volume", "vol.": "volume"}
    df = df.rename(columns=rename)
    for col in ("open", "high", "low", "close"):
        if col not in df.columns:
            raise ValueError(f"Missing column: {col}")
    if "volume" not in df.columns:
        df["volume"] = 0.0
    df = df[["open", "high", "low", "close", "volume"]].copy()
    df.index = pd.to_datetime(df.index, utc=True)
    df.sort_index(inplace=True)
    df.dropna(subset=["open", "high", "low", "close"], inplace=True)
    return df


def fetch_yfinance(symbol: str, interval: str = "1d", period: str | None = None) -> pd.DataFrame:
    if not _HAS_YF:
        raise RuntimeError("yfinance not installed")
    period = period or YF_PERIOD_MAP.get(interval, "1y")
    ticker = yf.Ticker(symbol)
    df = ticker.history(period=period, interval=interval, auto_adjust=True)
    if df.empty:
        raise ValueError(f"No data returned for {symbol}")
    return _normalize_df(df)


def fetch_ccxt(symbol: str, interval: str = "1d", limit: int = 500) -> pd.DataFrame:
    if not _HAS_CCXT:
        raise RuntimeError("ccxt not installed")
    api_key    = os.getenv("CCXT_API_KEY", "")
    api_secret = os.getenv("CCXT_SECRET", "")
    exchange_id = os.getenv("CCXT_EXCHANGE", "binance")

    exchange_cls = getattr(ccxt, exchange_id, None)
    if exchange_cls is None:
        raise ValueError(f"Unknown ccxt exchange: {exchange_id}")

    ex = exchange_cls({
        "apiKey": api_key or None,
        "secret": api_secret or None,
        "enableRateLimit": True,
    })
    tf = CCXT_TF_MAP.get(interval, "1d")
    raw = ex.fetch_ohlcv(symbol, timeframe=tf, limit=limit)
    df = pd.DataFrame(raw, columns=["timestamp", "open", "high", "low", "close", "volume"])
    df["timestamp"] = pd.to_datetime(df["timestamp"], unit="ms", utc=True)
    df.set_index("timestamp", inplace=True)
    df.sort_index(inplace=True)
    return df


def fetch(source: str, symbol: str, interval: str = "1d", period: str | None = None) -> pd.DataFrame:
    """Unified fetch entry point."""
    if source == "yfinance":
        return fetch_yfinance(symbol, interval, period)
    if source == "ccxt":
        return fetch_ccxt(symbol, interval)
    raise ValueError(f"Unknown source: {source}")
