"use client";

import { useEffect, useState } from "react";

export interface Source {
  id: string;
  name: string;
  enabled: boolean;
  reason?: string;
}

export interface ScanParams {
  source: string;
  symbol: string;
  interval: string;
}

interface Props {
  onScan: (params: ScanParams) => void;
  loading: boolean;
}

const INTERVALS = ["1m", "5m", "15m", "1h", "4h", "1d"];

export default function AssetSelector({ onScan, loading }: Props) {
  const [sources, setSources]   = useState<Source[]>([]);
  const [source, setSource]     = useState("yfinance");
  const [symbols, setSymbols]   = useState<string[]>([]);
  const [symbol, setSymbol]     = useState("");
  const [interval, setInterval] = useState("1d");

  // Load sources on mount
  useEffect(() => {
    fetch("http://localhost:8000/api/sources")
      .then((r) => r.json())
      .then((data: Source[]) => {
        setSources(data);
        const first = data.find((s) => s.enabled);
        if (first) setSource(first.id);
      })
      .catch(console.error);
  }, []);

  // Load symbols when source changes
  useEffect(() => {
    if (!source) return;
    fetch(`http://localhost:8000/api/assets?source=${source}`)
      .then((r) => r.json())
      .then((data: string[]) => {
        setSymbols(data);
        setSymbol(data[0] ?? "");
      })
      .catch(console.error);
  }, [source]);

  const handleScan = () => {
    if (!symbol) return;
    onScan({ source, symbol, interval });
  };

  return (
    <div className="flex flex-wrap items-center gap-3 p-4 bg-gray-900 border-b border-gray-700">
      {/* Source */}
      <div className="flex flex-col gap-1">
        <label className="text-xs text-gray-400 uppercase tracking-wide">Source</label>
        <select
          value={source}
          onChange={(e) => setSource(e.target.value)}
          className="bg-gray-800 border border-gray-600 text-white rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
        >
          {sources.map((s) => (
            <option key={s.id} value={s.id} disabled={!s.enabled}>
              {s.name}{!s.enabled && s.reason ? ` (${s.reason})` : ""}
            </option>
          ))}
        </select>
      </div>

      {/* Symbol */}
      <div className="flex flex-col gap-1">
        <label className="text-xs text-gray-400 uppercase tracking-wide">Symbol</label>
        <select
          value={symbol}
          onChange={(e) => setSymbol(e.target.value)}
          className="bg-gray-800 border border-gray-600 text-white rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
        >
          {symbols.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {/* Interval */}
      <div className="flex flex-col gap-1">
        <label className="text-xs text-gray-400 uppercase tracking-wide">Interval</label>
        <select
          value={interval}
          onChange={(e) => setInterval(e.target.value)}
          className="bg-gray-800 border border-gray-600 text-white rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
        >
          {INTERVALS.map((tf) => (
            <option key={tf} value={tf}>{tf}</option>
          ))}
        </select>
      </div>

      {/* Scan button */}
      <div className="flex flex-col gap-1">
        <label className="text-xs text-transparent select-none">.</label>
        <button
          onClick={handleScan}
          disabled={loading || !symbol}
          className="px-5 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 disabled:cursor-not-allowed text-white text-sm font-semibold rounded transition-colors"
        >
          {loading ? "Scanning…" : "Scan"}
        </button>
      </div>

      {/* Current selection badge */}
      {symbol && (
        <div className="ml-auto flex items-center gap-2">
          <span className="text-gray-400 text-sm">Scanning:</span>
          <span className="bg-blue-900 text-blue-200 text-sm font-mono px-2 py-0.5 rounded">
            {symbol} · {interval}
          </span>
        </div>
      )}
    </div>
  );
}
