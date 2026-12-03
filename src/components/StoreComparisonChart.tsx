import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ExternalLink, Info, Pencil, Plus, Trash2 } from 'lucide-react';
import type { CurrencyCode, StoreOffer, TrackedProduct } from '../types/priceTracker';
import { formatPrice, getReferenceRateLabel } from '../services/currency';
import { getNormalizedStoreOffers, type NormalizedStoreOffer } from '../services/priceAnalytics';
import { getSafeExternalUrl } from '../services/priceProvider';

interface StoreComparisonChartProps {
  product: TrackedProduct;
  comparisonCurrency?: CurrencyCode;
  onAddStoreOffer?: () => void;
  onEditStoreOffer?: (offer: StoreOffer) => void;
  onDeleteStoreOffer?: (offer: StoreOffer) => void;
  height?: number;
}

interface BarTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: NormalizedStoreOffer }>;
}

function CustomStoreTooltip({ active, payload }: BarTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const offer = payload[0].payload;
  return (
    <div className="rounded-lg border border-slate-700/80 bg-[#0F1522] px-3.5 py-2.5 shadow-xl">
      <div className="text-xs font-medium text-slate-200">{offer.storeName}</div>
      <div className="mt-1 font-mono-tabular text-sm font-semibold text-slate-100">
        {formatPrice(offer.convertedPrice, offer.targetCurrency, { includeCode: true })}
      </div>
      {offer.requiresConversion && (
        <div className="mt-0.5 font-mono-tabular text-xs text-slate-400">
          Native: {formatPrice(offer.currentPrice, offer.currency, { includeCode: true })}
        </div>
      )}
      <div className="mt-1 text-xs text-slate-400">
        {offer.inStock ? 'In stock' : 'Out of stock'} · Updated {offer.lastUpdated}
      </div>
    </div>
  );
}

export function StoreComparisonChart({
  product,
  comparisonCurrency = product.currency,
  onAddStoreOffer,
  onEditStoreOffer,
  onDeleteStoreOffer,
  height = 240,
}: StoreComparisonChartProps) {
  const { offers, cheapestOffer, hasMixedCurrencies } = useMemo(
    () => getNormalizedStoreOffers(product, comparisonCurrency),
    [product, comparisonCurrency]
  );

  return (
    <div className="space-y-4">
      {cheapestOffer && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
          <div>
            <div className="text-xs text-slate-400">Cheapest recorded price</div>
            <div className="mt-1 flex flex-wrap items-baseline gap-2.5">
              <span className="font-mono-tabular text-xl font-semibold text-emerald-400">
                {formatPrice(cheapestOffer.convertedPrice, cheapestOffer.targetCurrency, {
                  includeCode: true,
                })}
              </span>
              <span className="text-sm text-slate-300">at {cheapestOffer.storeName}</span>
            </div>
          </div>

          {onAddStoreOffer && (
            <button
              type="button"
              onClick={onAddStoreOffer}
              className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/60 px-3.5 py-1.5 text-xs font-medium text-slate-100 transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Store Offer
            </button>
          )}
        </div>
      )}

      {hasMixedCurrencies && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-xs text-amber-200/90">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span>
            Store offers with different currencies were converted to {comparisonCurrency} using static
            reference FX rates so amounts are never mixed raw.
          </span>
        </div>
      )}

      {offers.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-800 py-10 text-center">
          <p className="text-sm text-slate-300">No store offers recorded yet.</p>
        </div>
      ) : (
        <>
          <div style={{ width: '100%', height }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={offers} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
                <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="storeName"
                  stroke="#64748B"
                  tick={{ fill: '#CBD5E1', fontSize: 12 }}
                  tickLine={false}
                  axisLine={{ stroke: '#1E293B' }}
                />
                <YAxis
                  stroke="#64748B"
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  width={72}
                  tickFormatter={(value: number) =>
                    formatPrice(value, comparisonCurrency, { compact: true })
                  }
                />
                <Tooltip
                  cursor={{ fill: 'rgba(148, 163, 184, 0.06)' }}
                  content={<CustomStoreTooltip />}
                />
                <Bar dataKey="convertedPrice" radius={[6, 6, 0, 0]} maxBarSize={56} isAnimationActive={false}>
                  {offers.map((entry, idx) => (
                    <Cell
                      key={entry.id}
                      fill={idx === 0 ? '#10B981' : '#3B82F6'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="divide-y divide-slate-800/80 border-t border-slate-800/80">
            {offers.map((offer, index) => {
              const isCheapest = index === 0;
              const diffFromCheapest = cheapestOffer
                ? offer.convertedPrice - cheapestOffer.convertedPrice
                : 0;
              return (
                <div
                  key={offer.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-slate-100 truncate">
                        {offer.storeName}
                      </span>
                      {isCheapest && (
                        <span className="text-xs font-medium text-emerald-400 whitespace-nowrap">
                          · Lowest recorded
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span>{offer.inStock ? 'In stock' : 'Out of stock'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">Updated {offer.lastUpdated}</span>
                      {offer.requiresConversion && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular text-amber-300/90">
                            {getReferenceRateLabel(offer.currency, offer.targetCurrency)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      <div
                        className={`font-mono-tabular font-semibold ${
                          isCheapest ? 'text-emerald-400' : 'text-slate-100'
                        }`}
                      >
                        {formatPrice(offer.convertedPrice, offer.targetCurrency, {
                          includeCode: true,
                        })}
                      </div>
                      {diffFromCheapest > 0.01 && (
                        <div className="font-mono-tabular text-xs text-slate-400">
                          +{formatPrice(diffFromCheapest, offer.targetCurrency)} vs lowest
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {(() => {
                        const safeUrl = getSafeExternalUrl(offer.storeUrl);
                        if (!safeUrl) return null;
                        return (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open ${offer.storeName} product page`}
                            className="inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-md border border-slate-800 text-slate-400 transition-colors hover:border-slate-700 hover:text-slate-100"
                          >
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        );
                      })()}

                      {(() => {
                        const storedOffer = product.storeOffers.find(
                          (item) => item.id === offer.id
                        );
                        if (!storedOffer) return null;
                        const canDelete =
                          product.storeOffers.length > 1 ||
                          storedOffer.storeName.trim().toLowerCase() !==
                            product.storeName.trim().toLowerCase();

                        return (
                          <>
                            {onEditStoreOffer && (
                              <button
                                type="button"
                                onClick={() => onEditStoreOffer(storedOffer)}
                                aria-label={`Edit ${storedOffer.storeName} offer`}
                                title={`Edit ${storedOffer.storeName} offer`}
                                className="inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-md border border-slate-800 text-slate-400 transition-colors hover:border-slate-700 hover:text-slate-100"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                            {onDeleteStoreOffer && canDelete && (
                              <button
                                type="button"
                                onClick={() => onDeleteStoreOffer(storedOffer)}
                                aria-label={`Delete ${storedOffer.storeName} offer`}
                                title={`Delete ${storedOffer.storeName} offer`}
                                className="inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-md border border-slate-800 text-slate-400 transition-colors hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
