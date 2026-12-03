import { useMemo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Plus } from 'lucide-react';
import type { CurrencyCode, PriceRecord, TimeRangeFilter } from '../types/priceTracker';
import { formatPrice } from '../services/currency';
import { computeHistoryStats, filterHistoryByRange } from '../services/priceAnalytics';

interface PriceHistoryChartProps {
  history: PriceRecord[];
  currency: CurrencyCode;
  targetPrice: number | null;
  timeRange: TimeRangeFilter;
  onTimeRangeChange: (range: TimeRangeFilter) => void;
  onAddPriceRecord?: () => void;
  height?: number;
}

const TIME_RANGES: { id: TimeRangeFilter; label: string }[] = [
  { id: '7d', label: '7D' },
  { id: '30d', label: '30D' },
  { id: '90d', label: '90D' },
  { id: '1y', label: '1Y' },
  { id: 'all', label: 'All' },
];

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: PriceRecord }>;
  currency: CurrencyCode;
}

function CustomPriceTooltip({ active, payload, currency }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const record = payload[0].payload;
  return (
    <div className="rounded-lg border border-slate-700/80 bg-[#0F1522] px-3.5 py-2.5 shadow-xl">
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <span className="font-mono-tabular">{record.date}</span>
        <span aria-hidden="true">·</span>
        <span>{record.storeName}</span>
      </div>
      <div className="mt-1 font-mono-tabular text-sm font-semibold text-slate-100">
        {formatPrice(record.price, currency, { includeCode: true })}
      </div>
      {record.note && <p className="mt-1 text-xs text-slate-400">{record.note}</p>}
      {record.isDemoData && (
        <p className="mt-1 text-[11px] font-medium text-amber-400/90">DEMO DATA</p>
      )}
    </div>
  );
}

export function PriceHistoryChart({
  history,
  currency,
  targetPrice,
  timeRange,
  onTimeRangeChange,
  onAddPriceRecord,
  height = 300,
}: PriceHistoryChartProps) {
  const filteredHistory = useMemo(
    () => filterHistoryByRange(history, timeRange, currency),
    [history, timeRange, currency]
  );

  const stats = useMemo(
    () => computeHistoryStats(filteredHistory, currency),
    [filteredHistory, currency]
  );

  const yDomain = useMemo(() => {
    if (filteredHistory.length === 0) return [0, 100];
    const prices = filteredHistory.map((item) => item.price);
    if (targetPrice && targetPrice > 0) {
      prices.push(targetPrice);
    }
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const pad = Math.max((max - min) * 0.14, max * 0.04, 1);
    return [Math.max(0, Math.floor(min - pad)), Math.ceil(max + pad)];
  }, [filteredHistory, targetPrice]);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4">
        <div
          className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0B0F17] p-1"
          role="group"
          aria-label="Time range filter"
        >
          {TIME_RANGES.map((item) => {
            const active = timeRange === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTimeRangeChange(item.id)}
                className={`min-h-[40px] sm:min-h-[32px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {stats && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
            <div>
              <span className="text-slate-400">Min: </span>
              <span className="font-mono-tabular font-semibold text-emerald-400">
                {formatPrice(stats.min, currency)}
              </span>
            </div>
            <div>
              <span className="text-slate-400">Avg: </span>
              <span className="font-mono-tabular font-semibold text-slate-200">
                {formatPrice(stats.avg, currency)}
              </span>
            </div>
            <div>
              <span className="text-slate-400">Max: </span>
              <span className="font-mono-tabular font-semibold text-rose-400">
                {formatPrice(stats.max, currency)}
              </span>
            </div>
          </div>
        )}
      </div>

      {filteredHistory.length === 0 ? (
        <div
          style={{ height }}
          className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-800 bg-[#0B0F17]/60 px-6 text-center"
        >
          <p className="text-sm font-medium text-slate-200">
            No price records found in this {timeRange === 'all' ? 'product history' : `${timeRange.toUpperCase()} window`}
          </p>
          <p className="mt-1 max-w-md text-xs text-slate-400">
            Select a wider date range or manually log a dated price entry to track movement over time.
          </p>
          {onAddPriceRecord && (
            <button
              type="button"
              onClick={onAddPriceRecord}
              className="mt-4 inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-500 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Log Price Record
            </button>
          )}
        </div>
      ) : (
        <div style={{ width: '100%', height }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={filteredHistory} margin={{ top: 10, right: 14, left: 4, bottom: 4 }}>
              <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="date"
                stroke="#64748B"
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: '#1E293B' }}
                minTickGap={24}
              />
              <YAxis
                domain={yDomain}
                stroke="#64748B"
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={72}
                tickFormatter={(value: number) => formatPrice(value, currency, { compact: true })}
              />
              <Tooltip content={<CustomPriceTooltip currency={currency} />} />
              {targetPrice && targetPrice > 0 && (
                <ReferenceLine
                  y={targetPrice}
                  stroke="#10B981"
                  strokeDasharray="5 5"
                  strokeWidth={1.5}
                  label={{
                    value: `Target ${formatPrice(targetPrice, currency)}`,
                    position: 'insideTopRight',
                    fill: '#10B981',
                    fontSize: 11,
                  }}
                />
              )}
              <Line
                type="monotone"
                dataKey="price"
                stroke="#3B82F6"
                strokeWidth={2.25}
                dot={{ r: 3.5, fill: '#0B0F17', stroke: '#3B82F6', strokeWidth: 2 }}
                activeDot={{ r: 5.5, fill: '#60A5FA', stroke: '#0B0F17', strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
