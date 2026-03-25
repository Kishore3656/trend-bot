"use client";

import { useEffect, useRef } from "react";
import {
  createChart,
  createSeriesMarkers,
  CandlestickSeries,
  LineSeries,
  ColorType,
  CrosshairMode,
  type IChartApi,
  type CandlestickData,
  type LineData,
  type Time,
} from "lightweight-charts";
import type { Signal } from "./SignalTable";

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

interface Props {
  candles: Candle[];
  trendlines: Trendline[];
  signals: Signal[];
}

function toTimestamp(ts: string): number {
  return Math.floor(new Date(ts).getTime() / 1000);
}

export default function ChartView({ candles, trendlines, signals }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    if (!containerRef.current || !candles.length) return;

    // Clean up previous chart
    if (chartRef.current) {
      chartRef.current.remove();
      chartRef.current = null;
    }

    const chart = createChart(containerRef.current, {
      width:  containerRef.current.clientWidth,
      height: 420,
      layout: {
        background: { type: ColorType.Solid, color: "#111827" },
        textColor: "#9ca3af",
      },
      grid: {
        vertLines: { color: "#1f2937" },
        horzLines: { color: "#1f2937" },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: "#374151" },
      timeScale: { borderColor: "#374151", timeVisible: true },
    });
    chartRef.current = chart;

    // Candlestick series (v5 API)
    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor:         "#22c55e",
      downColor:       "#ef4444",
      borderUpColor:   "#22c55e",
      borderDownColor: "#ef4444",
      wickUpColor:     "#22c55e",
      wickDownColor:   "#ef4444",
    });

    const candleData: CandlestickData[] = candles.map((c) => ({
      time:  toTimestamp(c.time) as Time,
      open:  c.open,
      high:  c.high,
      low:   c.low,
      close: c.close,
    }));
    candleSeries.setData(candleData);

    // Trendlines
    trendlines.forEach((tl) => {
      const isUp = tl.kind === "uptrend";
      const lineSeries = chart.addSeries(LineSeries, {
        color:            isUp ? "#22c55e" : "#ef4444",
        lineWidth:        2,
        lineStyle:        2, // dashed
        priceLineVisible: false,
        lastValueVisible: false,
      });

      // Extend trendline across all candle timestamps beyond x2
      const x1t = toTimestamp(tl.x1_ts);
      const x2t = toTimestamp(tl.x2_ts);

      // Build points: from x1 through last candle
      const points: LineData[] = [];
      candles.forEach((c) => {
        const t = toTimestamp(c.time);
        if (t >= x1t) {
          // Compute bar index as fraction of the trendline extension
          // Use price interpolation via slope
          const barFrac = (t - x1t) / Math.max(x2t - x1t, 1);
          const price = tl.y1 + barFrac * (tl.y2 - tl.y1);
          points.push({ time: t as Time, value: price });
        }
      });
      if (points.length >= 2) lineSeries.setData(points);
    });

    // Signal markers on candlestick series
    if (signals.length > 0) {
      const markers = signals.map((s) => ({
        time:     toTimestamp(s.timestamp) as Time,
        position: s.direction === "BUY" ? ("belowBar" as const) : ("aboveBar" as const),
        color:    s.direction === "BUY" ? "#22c55e" : "#ef4444",
        shape:    s.direction === "BUY" ? ("arrowUp" as const) : ("arrowDown" as const),
        text:     `${s.star} ${s.direction}`,
      }));
      // Sort markers by time ascending (required by lightweight-charts)
      markers.sort((a, b) => (a.time as number) - (b.time as number));
      createSeriesMarkers(candleSeries, markers);
    }

    chart.timeScale().fitContent();

    // Resize observer
    const ro = new ResizeObserver(() => {
      if (containerRef.current) {
        chart.resize(containerRef.current.clientWidth, 420);
      }
    });
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [candles, trendlines, signals]);

  if (!candles.length) {
    return (
      <div className="flex items-center justify-center h-[420px] bg-gray-900 text-gray-500 text-sm rounded">
        Select an asset and click Scan to load the chart.
      </div>
    );
  }

  return <div ref={containerRef} className="w-full rounded overflow-hidden" />;
}
