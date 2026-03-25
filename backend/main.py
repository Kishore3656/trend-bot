"""
main.py
=======
FastAPI backend for the trendline trading bot dashboard.

Endpoints
---------
GET /api/sources            → list of available data sources
GET /api/assets?source=     → list of symbols for a source
GET /api/signals?symbol=&source=&interval=&period=
                            → { candles, trendlines, signals }
"""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

# Load .env before anything else
load_dotenv(Path(__file__).parent / ".env")

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

import data_feed as df_module
import trendline_engine as engine

app = FastAPI(title="Trendline Bot API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_methods=["GET"],
    allow_headers=["*"],
)


@app.get("/api/sources")
def sources():
    return df_module.get_sources()


@app.get("/api/assets")
def assets(source: str = Query(...)):
    syms = df_module.get_assets(source)
    if not syms:
        raise HTTPException(status_code=400, detail=f"Unknown or disabled source: {source}")
    return syms


@app.get("/api/signals")
def signals(
    symbol:   str = Query(...),
    source:   str = Query("yfinance"),
    interval: str = Query("1d"),
    period:   str | None = Query(None),
):
    try:
        df = df_module.fetch(source, symbol, interval, period)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    result = engine.analyze(df)
    return result


@app.get("/health")
def health():
    return {"status": "ok"}
