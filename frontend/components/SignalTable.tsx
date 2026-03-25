"use client";

export interface Signal {
  bar: number;
  timestamp: string;
  direction: "BUY" | "SELL";
  signal_type: "break" | "bounce";
  star: "★" | "☆";
  price: number;
  trendline_kind: string;
  trendline_value: number;
}

interface Props {
  signals: Signal[];
  symbol: string;
}

export default function SignalTable({ signals, symbol }: Props) {
  if (!signals.length) {
    return (
      <div className="flex items-center justify-center h-40 text-gray-500 text-sm">
        No signals detected. Try a different asset or timeframe.
      </div>
    );
  }

  return (
    <div className="overflow-auto max-h-[400px]">
      <table className="w-full text-sm border-collapse">
        <thead className="sticky top-0 bg-gray-900 z-10">
          <tr className="text-gray-400 text-xs uppercase tracking-wide border-b border-gray-700">
            <th className="text-left px-3 py-2">Time</th>
            <th className="text-left px-3 py-2">Symbol</th>
            <th className="text-left px-3 py-2">Direction</th>
            <th className="text-left px-3 py-2">Type</th>
            <th className="text-right px-3 py-2">Price</th>
            <th className="text-center px-3 py-2">Signal</th>
          </tr>
        </thead>
        <tbody>
          {signals.map((s, i) => {
            const isBuy = s.direction === "BUY";
            const rowBg = isBuy
              ? "bg-green-950 hover:bg-green-900"
              : "bg-red-950 hover:bg-red-900";
            const dirColor = isBuy ? "text-green-400" : "text-red-400";
            const starColor = s.signal_type === "break" ? "text-yellow-400" : "text-blue-400";
            const time = new Date(s.timestamp).toLocaleString(undefined, {
              month: "short", day: "numeric",
              hour: "2-digit", minute: "2-digit",
            });

            return (
              <tr key={i} className={`${rowBg} border-b border-gray-800 transition-colors`}>
                <td className="px-3 py-2 font-mono text-gray-300 whitespace-nowrap">{time}</td>
                <td className="px-3 py-2 font-mono text-white">{symbol}</td>
                <td className={`px-3 py-2 font-bold ${dirColor}`}>{s.direction}</td>
                <td className="px-3 py-2 text-gray-300 capitalize">{s.signal_type}</td>
                <td className="px-3 py-2 font-mono text-right text-white">
                  {s.price.toLocaleString(undefined, { maximumFractionDigits: 6 })}
                </td>
                <td className={`px-3 py-2 text-center text-xl ${starColor}`} title={
                  s.signal_type === "break"
                    ? "★ Trendline Break"
                    : "☆ Trendline Bounce"
                }>
                  {s.star}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
