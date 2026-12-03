import { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Plus,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { PriceHistoryChart } from '../components/PriceHistoryChart';
import { CURRENCY_LIST, formatPrice } from '../services/currency';
import {
  computeSafePortfolioAverage,
  getProductPriceDelta,
  getTargetStatus,
} from '../services/priceAnalytics';
import type {
  AppView,
  CurrencyCode,
  TimeRangeFilter,
  TrackedProduct,
  TrackingActivity,
} from '../types/priceTracker';

interface DashboardPageProps {
  products: TrackedProduct[];
  activities: TrackingActivity[];
  isLoading: boolean;
  onSelectProduct: (productId: string) => void;
  onAddProduct: () => void;
  onLogPrice: (product: TrackedProduct) => void;
  onNavigate: (view: AppView) => void;
}

type AverageCurrencyScope =
  | { type: 'converted'; currency: CurrencyCode }
  | { type: 'native'; currency: CurrencyCode };

function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function DashboardPage({
  products,
  activities,
  isLoading,
  onSelectProduct,
  onAddProduct,
  onLogPrice,
  onNavigate,
}: DashboardPageProps) {
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [chartRange, setChartRange] = useState<TimeRangeFilter>('90d');
  const [avgScope, setAvgScope] = useState<AverageCurrencyScope>({
    type: 'converted',
    currency: 'USD',
  });

  const activeProduct = useMemo(() => {
    if (products.length === 0) return null;
    return products.find((p) => p.id === selectedProductId) ?? products[0];
  }, [products, selectedProductId]);

  const metrics = useMemo(() => {
    let decreases = 0;
    let increases = 0;
    let targetsReached = 0;

    for (const product of products) {
      const { direction } = getProductPriceDelta(product);
      if (direction === 'down') decreases += 1;
      if (direction === 'up') increases += 1;
      if (getTargetStatus(product).reached) targetsReached += 1;
    }

    const averageSummary = computeSafePortfolioAverage(products, avgScope);

    return {
      total: products.length,
      decreases,
      increases,
      targetsReached,
      averageSummary,
    };
  }, [products, avgScope]);

  const availableNativeCurrencies = useMemo(() => {
    const set = new Set<CurrencyCode>();
    for (const product of products) {
      set.add(product.currency);
    }
    return Array.from(set);
  }, [products]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((slot) => (
            <div
              key={slot}
              className="h-28 animate-pulse rounded-xl border border-slate-800/80 bg-[#111827] p-5"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <div className="h-96 animate-pulse rounded-xl border border-slate-800/80 bg-[#111827] xl:col-span-2" />
          <div className="h-96 animate-pulse rounded-xl border border-slate-800/80 bg-[#111827]" />
        </div>
      </div>
    );
  }

  if (products.length === 0) {
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-[#111827]/70 p-8 text-center">
        <h2 className="text-xl font-semibold text-slate-100">No tracked products yet</h2>
        <p className="mt-2 max-w-md text-sm text-slate-400">
          Add your first international product with its store, currency, and current price to begin
          building historical price charts and cross-store comparisons.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onAddProduct}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500"
          >
            <Plus className="h-4 w-4" />
            Add First Product
          </button>
          <button
            type="button"
            onClick={() => onNavigate('data-api')}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-100"
          >
            Restore Demo Data
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Summary Row */}
      <section aria-label="Portfolio summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-800/80 bg-[#111827] p-5">
          <div className="text-xs font-medium text-slate-400">Total Tracked Products</div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-mono-tabular text-3xl font-semibold text-slate-50">
              {metrics.total}
            </span>
            <span className="text-xs text-slate-400">
              {availableNativeCurrencies.length} currenc
              {availableNativeCurrencies.length === 1 ? 'y' : 'ies'}
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-400">
            {metrics.targetsReached} target{metrics.targetsReached === 1 ? '' : 's'} currently reached
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#111827] p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-400">Average Tracked Price</span>
            <select
              aria-label="Average price currency scope"
              value={
                avgScope.type === 'converted'
                  ? `converted:${avgScope.currency}`
                  : `native:${avgScope.currency}`
              }
              onChange={(e) => {
                const [mode, code] = e.target.value.split(':') as [
                  'converted' | 'native',
                  CurrencyCode,
                ];
                setAvgScope({ type: mode, currency: code });
              }}
              className="rounded-md border border-slate-700/80 bg-[#0B0F17] px-2 py-0.5 font-mono-tabular text-[11px] text-slate-200 focus:border-blue-500 focus:outline-none"
            >
              <optgroup label="Converted (Ref. FX)">
                {CURRENCY_LIST.map((curr) => (
                  <option key={`conv-${curr.code}`} value={`converted:${curr.code}`}>
                    {curr.code} Equiv.
                  </option>
                ))}
              </optgroup>
              {availableNativeCurrencies.length > 0 && (
                <optgroup label="Native Only (No FX)">
                  {availableNativeCurrencies.map((code) => (
                    <option key={`nat-${code}`} value={`native:${code}`}>
                      {code} Native
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>
          <div className="mt-2 font-mono-tabular text-3xl font-semibold text-slate-50">
            {metrics.averageSummary.average !== null
              ? formatPrice(metrics.averageSummary.average, metrics.averageSummary.currency)
              : '—'}
          </div>
          <div className="mt-2 text-xs text-slate-400">
            {metrics.averageSummary.isConverted
              ? `Across ${metrics.averageSummary.count} items · Ref. FX conversion`
              : `${metrics.averageSummary.count} native ${metrics.averageSummary.currency} item${
                  metrics.averageSummary.count === 1 ? '' : 's'
                }`}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#111827] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>Price Decreases</span>
            <TrendingDown className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 font-mono-tabular text-3xl font-semibold text-emerald-400">
            {metrics.decreases}
          </div>
          <div className="mt-2 text-xs text-slate-400">
            Lower than previous recorded price
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#111827] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>Price Increases</span>
            <TrendingUp className="h-4 w-4 text-rose-400" />
          </div>
          <div className="mt-2 font-mono-tabular text-3xl font-semibold text-rose-400">
            {metrics.increases}
          </div>
          <div className="mt-2 text-xs text-slate-400">
            Higher than previous recorded price
          </div>
        </div>
      </section>

      {/* Main Analytics Split */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Price Trend Explorer */}
        <section className="rounded-xl border border-slate-800/80 bg-[#111827] p-6 xl:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800/80 pb-4">
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold text-slate-100">Price History Explorer</h2>
              {activeProduct && (
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span>{activeProduct.storeName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">{activeProduct.currency}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular text-slate-200">
                    {formatPrice(activeProduct.currentPrice, activeProduct.currency)}
                  </span>
                  {activeProduct.isDemoData && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-amber-400/90">DEMO DATA</span>
                    </>
                  )}
                </div>
              )}
            </div>

            {activeProduct && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Select product for price chart"
                  value={activeProduct.id}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  className="max-w-[230px] rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
                >
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name} ({product.currency})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => onLogPrice(activeProduct)}
                  className="min-h-[44px] sm:min-h-[36px] rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap"
                >
                  Log Price
                </button>
                <button
                  type="button"
                  onClick={() => onSelectProduct(activeProduct.id)}
                  className="inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 transition-colors hover:bg-slate-700 whitespace-nowrap"
                >
                  Details
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          {activeProduct && (
            <div className="pt-4">
              <PriceHistoryChart
                history={activeProduct.priceHistory}
                currency={activeProduct.currency}
                targetPrice={activeProduct.targetPrice}
                timeRange={chartRange}
                onTimeRangeChange={setChartRange}
                onAddPriceRecord={() => onLogPrice(activeProduct)}
                height={300}
              />
            </div>
          )}
        </section>

        {/* Recent Tracking Activity */}
        <section className="flex flex-col rounded-xl border border-slate-800/80 bg-[#111827] p-6">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-100">Recent Tracking Activity</h2>
              <p className="mt-0.5 text-xs text-slate-400">Latest recorded price events</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('products')}
              className="inline-flex min-h-[40px] sm:min-h-0 items-center text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
            >
              View all
            </button>
          </div>

          {activities.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
              <p className="text-sm text-slate-300">No tracking activity logged yet.</p>
              <p className="mt-1 text-xs text-slate-400">
                Updates appear here when you add products or log prices.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-800/80">
              {activities.slice(0, 6).map((item) => {
                const isDrop =
                  item.type === 'price_drop' || item.type === 'target_reached';
                const isUp = item.type === 'price_increase';
                return (
                  <li key={item.id} className="py-3.5">
                    <button
                      type="button"
                      onClick={() => onSelectProduct(item.productId)}
                      className="group block w-full text-left focus-visible:outline-none"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium text-slate-100 transition-colors group-hover:text-blue-400">
                            {item.productName}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                            <span>{item.storeName}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">{formatRelativeDate(item.timestamp)}</span>
                            {item.isDemoData && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-amber-400/90">DEMO DATA</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <div className="font-mono-tabular text-sm font-semibold text-slate-100">
                            {formatPrice(item.price, item.currency)}
                          </div>
                          {item.type === 'target_reached' && (
                            <div className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                              <CheckCircle2 className="h-3 w-3" />
                              Target hit
                            </div>
                          )}
                          {item.type === 'price_drop' && (
                            <div className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                              <ArrowDownRight className="h-3 w-3" />
                              Price drop
                            </div>
                          )}
                          {isUp && (
                            <div className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-rose-400">
                              <ArrowUpRight className="h-3 w-3" />
                              Price increase
                            </div>
                          )}
                          {!isDrop && !isUp && (
                            <div className="mt-0.5 text-xs text-slate-400">
                              {item.type === 'product_added'
                                ? 'Added'
                                : item.type === 'store_offer_added'
                                  ? 'Store offer'
                                  : 'Updated'}
                            </div>
                          )}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Tracked Products Watchlist Table */}
      <section className="rounded-xl border border-slate-800/80 bg-[#111827] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100">Target & Store Watchlist</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Native-currency overview across all tracked products
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('targets')}
            className="inline-flex min-h-[40px] sm:min-h-0 items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
          >
            Manage targets
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800/80 text-xs font-medium text-slate-400">
                <th className="py-3 pr-4">Product</th>
                <th className="py-3 px-4">Store</th>
                <th className="py-3 px-4 text-right">Current Price</th>
                <th className="py-3 px-4 text-right">Target Price</th>
                <th className="py-3 pl-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {products.map((product) => {
                const target = getTargetStatus(product);
                return (
                  <tr
                    key={product.id}
                    className="transition-colors hover:bg-slate-800/35"
                  >
                    <td className="py-3 pr-4">
                      <button
                        type="button"
                        onClick={() => onSelectProduct(product.id)}
                        className="font-medium text-slate-100 hover:text-blue-400 text-left"
                      >
                        {product.name}
                      </button>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
                        <span>{product.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">{product.currency}</span>
                        {product.isDemoData && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-400/90">DEMO DATA</span>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-300">{product.storeName}</td>
                    <td className="py-3 px-4 text-right font-mono-tabular font-medium text-slate-100">
                      {formatPrice(product.currentPrice, product.currency)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-slate-300">
                      {target.hasTarget && target.targetPrice !== null
                        ? formatPrice(target.targetPrice, product.currency)
                        : '—'}
                    </td>
                    <td className="py-3 pl-4 text-right">
                      {!target.hasTarget ? (
                        <span className="text-xs text-slate-500">No target</span>
                      ) : target.reached ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Reached ({formatPrice(Math.abs(target.difference), product.currency)} below)
                        </span>
                      ) : (
                        <span className="font-mono-tabular text-xs text-amber-300">
                          {formatPrice(target.difference, product.currency)} above
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
