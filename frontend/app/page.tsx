"use client";

import { useState } from "react";
import AssetSelector, { type ScanParams } from "@/components/AssetSelector";
import SignalTable, { type Signal } from "@/components/SignalTable";
import ChartView from "@/components/ChartView";

interface Trendline {
  kind: "uptrend" | "downtrend";
  x1_ts: string;
  y1: number;
  x2_ts: string;
  y2: number;
  slope: number;
  intercept: number;
}

interface Candle {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

interface ScanResult {
  candles: Candle[];
  trendlines: Trendline[];
  signals: Signal[];
}

export default function Dashboard() {
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState<string | null>(null);
  const [result, setResult]     = useState<ScanResult | null>(null);
  const [lastScan, setLastScan] = useState<ScanParams | null>(null);

  async function handleScan(params: ScanParams) {
    setLoading(true);
    setError(null);
    setLastScan(params);
    try {
      const url = new URL("http://localhost:8000/api/signals");
      url.searchParams.set("symbol",   params.symbol);
      url.searchParams.set("source",   params.source);
      url.searchParams.set("interval", params.interval);
      const res = await fetch(url.toString());
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { detail?: string }).detail ?? `HTTP ${res.status}`);
      }
      const data: ScanResult = await res.json();
      setResult(data);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  const breakCount  = result?.signals.filter((s) => s.signal_type === "break").length  ?? 0;
  const bounceCount = result?.signals.filter((s) => s.signal_type === "bounce").length ?? 0;
  const buyCount    = result?.signals.filter((s) => s.direction === "BUY").length   ?? 0;
  const sellCount   = result?.signals.filter((s) => s.direction === "SELL").length  ?? 0;

  return (
    <div className="min-h-screen bg-gray-950 text-white flex flex-col">
      {/* Header */}
      <header className="px-6 py-4 border-b border-gray-800 flex items-center gap-3">
        <div className="text-2xl">📈</div>
        <div>
          <h1 className="text-lg font-bold tracking-tight">Trendline Bot</h1>
          <p className="text-xs text-gray-400">Swing high/low pivot signals · ★ Break · ☆ Bounce</p>
        </div>
      </header>

      {/* Asset Selector */}
      <AssetSelector onScan={handleScan} loading={loading} />

      {/* Error */}
      {error && (
        <div className="mx-6 mt-4 px-4 py-3 bg-red-950 border border-red-700 text-red-300 rounded text-sm">
          {error}
        </div>
      )}

      {/* Stats bar */}
      {result && lastScan && (
        <div className="flex flex-wrap gap-4 px-6 py-3 border-b border-gray-800 text-sm">
          <StatChip label="Symbol"     value={lastScan.symbol}        color="blue"   />
          <StatChip label="Candles"    value={result.candles.length}  color="gray"   />
          <StatChip label="Trendlines" value={result.trendlines.length} color="gray" />
          <StatChip label="★ Breaks"   value={breakCount}             color="yellow" />
          <StatChip label="☆ Bounces"  value={bounceCount}            color="blue"   />
          <StatChip label="▲ BUY"      value={buyCount}               color="green"  />
          <StatChip label="▼ SELL"     value={sellCount}              color="red"    />
        </div>
      )}

      {/* Main content */}
      <main className="flex-1 grid grid-cols-1 xl:grid-cols-[1fr_400px]">
        {/* Chart */}
        <section className="p-6 border-b xl:border-b-0 xl:border-r border-gray-800">
          <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wide mb-3">
            Chart{lastScan ? ` · ${lastScan.symbol} ${lastScan.interval}` : ""}
          </h2>
          <ChartView
            candles={result?.candles ?? []}
            trendlines={result?.trendlines ?? []}
            signals={result?.signals ?? []}
          />
          {result && result.trendlines.length > 0 && (
            <div className="flex gap-4 mt-3 text-xs text-gray-400">
              <span className="flex items-center gap-1.5">
                <span className="inline-block w-6 border-t-2 border-green-500 border-dashed" />
                Uptrend line
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block w-6 border-t-2 border-red-500 border-dashed" />
                Downtrend line
              </span>
            </div>
          )}
        </section>

        {/* Signal table */}
        <section className="p-6">
          <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wide mb-3">
            Signals
            {result && (
              <span className="ml-2 text-white font-bold">{result.signals.length}</span>
            )}
          </h2>
          <div className="flex gap-4 mb-3 text-xs">
            <span className="text-yellow-400">★ = Break</span>
            <span className="text-blue-400">☆ = Bounce</span>
            <span className="text-green-400">■ BUY</span>
            <span className="text-red-400">■ SELL</span>
          </div>
          <SignalTable
            signals={result?.signals ?? []}
            symbol={lastScan?.symbol ?? ""}
          />
        </section>
      </main>
    </div>
  );
}

function StatChip({
  label,
  value,
  color,
}: {
  label: string;
  value: string | number;
  color: "blue" | "gray" | "yellow" | "green" | "red";
}) {
  const colors: Record<string, string> = {
    blue:   "bg-blue-900 text-blue-200",
    gray:   "bg-gray-800 text-gray-300",
    yellow: "bg-yellow-900 text-yellow-200",
    green:  "bg-green-900 text-green-200",
    red:    "bg-red-900 text-red-200",
  };
  return (
    <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs ${colors[color]}`}>
      <span className="opacity-70">{label}</span>
      <span className="font-bold">{value}</span>
    </div>
  );
}
