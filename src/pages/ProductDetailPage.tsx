import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { PriceHistoryChart } from '../components/PriceHistoryChart';
import { ProductThumbnail } from '../components/ProductThumbnail';
import { StoreComparisonChart } from '../components/StoreComparisonChart';
import { formatPrice } from '../services/currency';
import {
  comparePriceRecordsDesc,
  getProductPriceDelta,
  getTargetStatus,
} from '../services/priceAnalytics';
import { getSafeExternalUrl } from '../services/priceProvider';
import type { StorageSaveResult } from '../services/storage';
import type { StoreOffer, TimeRangeFilter, TrackedProduct } from '../types/priceTracker';

interface ProductDetailPageProps {
  product: TrackedProduct | null;
  onBack: () => void;
  onEdit: (product: TrackedProduct) => void;
  onDelete: (product: TrackedProduct) => void;
  onLogPrice: (product: TrackedProduct) => void;
  onAddStoreOffer: (product: TrackedProduct) => void;
  onEditStoreOffer: (product: TrackedProduct, offer: StoreOffer) => void;
  onDeleteStoreOffer: (product: TrackedProduct, offer: StoreOffer) => void;
  onUpdateTargetPrice: (productId: string, targetPrice: number | null) => StorageSaveResult;
  onDeleteHistoryRecord: (productId: string, recordId: string) => void;
}

export function ProductDetailPage({
  product,
  onBack,
  onEdit,
  onDelete,
  onLogPrice,
  onAddStoreOffer,
  onEditStoreOffer,
  onDeleteStoreOffer,
  onUpdateTargetPrice,
  onDeleteHistoryRecord,
}: ProductDetailPageProps) {
  const [timeRange, setTimeRange] = useState<TimeRangeFilter>('1y');
  const [targetInput, setTargetInput] = useState('');
  const [targetError, setTargetError] = useState<string | null>(null);
  const [targetSavedMessage, setTargetSavedMessage] = useState(false);

  useEffect(() => {
    if (!product) return;
    setTargetInput(product.targetPrice !== null ? String(product.targetPrice) : '');
    setTargetError(null);
    setTargetSavedMessage(false);
  }, [product]);

  if (!product) {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-[#111827] p-8 text-center">
        <h2 className="text-lg font-semibold text-slate-100">Product not found</h2>
        <p className="mt-1 text-sm text-slate-400">
          This product may have been removed from your local watchlist.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Products
        </button>
      </div>
    );
  }

  const { delta, percent, direction } = getProductPriceDelta(product);
  const target = getTargetStatus(product);
  const sortedHistory = [...product.priceHistory].sort(comparePriceRecordsDesc);
  const safeProductUrl = getSafeExternalUrl(product.productUrl);

  const handleTargetSubmit = (event: FormEvent) => {
    event.preventDefault();
    setTargetError(null);
    setTargetSavedMessage(false);

    let nextTarget: number | null = null;
    if (targetInput.trim() !== '') {
      const parsed = Number(targetInput);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setTargetError('Target price must be a positive number.');
        return;
      }
      nextTarget = parsed;
    }

    const saveResult = onUpdateTargetPrice(product.id, nextTarget);
    if (saveResult.ok) {
      setTargetSavedMessage(true);
    } else {
      setTargetError(
        'Updated in memory for this session only — browser LocalStorage failed to save.'
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-2 rounded-lg border border-slate-800 bg-[#111827] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-700 hover:bg-slate-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Products
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onLogPrice(product)}
            className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-500 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Log New Price
          </button>
          <button
            type="button"
            onClick={() => onEdit(product)}
            className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111827] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit
          </button>
          <button
            type="button"
            onClick={() => onDelete(product)}
            className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-300 transition-colors hover:bg-rose-500/20 whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete
          </button>
        </div>
      </div>

      {/* Product Overview Hero */}
      <section className="overflow-hidden rounded-xl border border-slate-800/80 bg-[#111827]">
        <div className="grid grid-cols-1 lg:grid-cols-12 lg:items-stretch">
          <div className="border-b border-slate-800/80 lg:col-span-5 lg:border-r lg:border-b-0">
            <ProductThumbnail
              name={product.name}
              category={product.category}
              imageUrl={product.imageUrl}
              className="aspect-[4/3] w-full lg:h-full"
            />
          </div>

          <div className="flex flex-col justify-between p-6 lg:col-span-7">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span>{product.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-slate-300">{product.storeName}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">{product.currency}</span>
                {product.isDemoData && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-amber-400/90">DEMO DATA</span>
                  </>
                )}
              </div>

              <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-50 text-balance">
                {product.name}
              </h1>

              {product.notes && (
                <p className="mt-2 text-sm text-slate-400">{product.notes}</p>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-3 text-xs">
                {safeProductUrl ? (
                  <a
                    href={safeProductUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-blue-400 hover:text-blue-300 hover:underline break-all"
                  >
                    <span>{safeProductUrl}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  </a>
                ) : (
                  <span className="text-slate-400 break-all">{product.productUrl}</span>
                )}
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-6 border-t border-slate-800/80 pt-5 sm:grid-cols-2">
              <div>
                <div className="text-xs text-slate-400">Current Recorded Price</div>
                <div className="mt-1 flex items-baseline gap-2.5">
                  <span className="font-mono-tabular text-3xl font-semibold text-slate-50">
                    {formatPrice(product.currentPrice, product.currency, { includeCode: true })}
                  </span>
                </div>
                <div className="mt-1.5">
                  {direction === 'down' && (
                    <span className="inline-flex items-center gap-1 font-mono-tabular text-xs font-medium text-emerald-400">
                      <ArrowDownRight className="h-3.5 w-3.5" />
                      Down {formatPrice(Math.abs(delta), product.currency)} (
                      {Math.abs(percent).toFixed(1)}%) from previous
                    </span>
                  )}
                  {direction === 'up' && (
                    <span className="inline-flex items-center gap-1 font-mono-tabular text-xs font-medium text-rose-400">
                      <ArrowUpRight className="h-3.5 w-3.5" />
                      Up +{formatPrice(delta, product.currency)} (+{percent.toFixed(1)}%) from
                      previous
                    </span>
                  )}
                  {direction === 'flat' && (
                    <span className="text-xs text-slate-400">Unchanged from prior entry</span>
                  )}
                </div>
              </div>

              {/* Target Price Control */}
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">Desired Target Price</span>
                  {target.hasTarget && (
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-medium ${
                        target.reached ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {target.reached && <CheckCircle2 className="h-3.5 w-3.5" />}
                      {target.reached
                        ? `Target reached (${formatPrice(Math.abs(target.difference), product.currency)} under)`
                        : `${formatPrice(target.difference, product.currency)} (${target.percentAway.toFixed(1)}%) above`}
                    </span>
                  )}
                </div>

                <form onSubmit={handleTargetSubmit} className="mt-2 flex items-center gap-2">
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    value={targetInput}
                    onChange={(e) => {
                      setTargetInput(e.target.value);
                      setTargetSavedMessage(false);
                    }}
                    placeholder={`Target in ${product.currency}`}
                    aria-label="Desired target price"
                    className="font-mono-tabular min-h-[44px] sm:min-h-[38px] w-full rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3 py-1.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] sm:min-h-[38px] shrink-0 rounded-lg bg-slate-800 px-3.5 py-1.5 text-xs font-medium text-slate-100 transition-colors hover:bg-slate-700 whitespace-nowrap"
                  >
                    Update Target
                  </button>
                </form>

                {targetError && <p className="mt-1.5 text-xs text-rose-400">{targetError}</p>}
                {targetSavedMessage && (
                  <p className="mt-1.5 text-xs text-emerald-400">Target price saved.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Charts Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="rounded-xl border border-slate-800/80 bg-[#111827] p-6 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-100">Price History Chart</h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Historical records in {product.currency}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onLogPrice(product)}
              className="inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Record
            </button>
          </div>
          <div className="pt-4">
            <PriceHistoryChart
              history={product.priceHistory}
              currency={product.currency}
              targetPrice={product.targetPrice}
              timeRange={timeRange}
              onTimeRangeChange={setTimeRange}
              onAddPriceRecord={() => onLogPrice(product)}
              height={310}
            />
          </div>
        </section>

        <section className="rounded-xl border border-slate-800/80 bg-[#111827] p-6 xl:col-span-5">
          <div className="border-b border-slate-800/80 pb-4">
            <h2 className="text-base font-semibold text-slate-100">Store Comparison</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Recorded store prices normalized to {product.currency}
            </p>
          </div>
          <div className="pt-4">
            <StoreComparisonChart
              product={product}
              comparisonCurrency={product.currency}
              onAddStoreOffer={() => onAddStoreOffer(product)}
              onEditStoreOffer={(offer) => onEditStoreOffer(product, offer)}
              onDeleteStoreOffer={(offer) => onDeleteStoreOffer(product, offer)}
              height={230}
            />
          </div>
        </section>
      </div>

      {/* Tracking History Ledger */}
      <section className="rounded-xl border border-slate-800/80 bg-[#111827] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100">Tracking History</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {sortedHistory.length} dated price record{sortedHistory.length === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        {sortedHistory.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">
            No price history entries recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800/80 text-xs font-medium text-slate-400">
                  <th className="py-3 pr-4">Date</th>
                  <th className="py-3 px-4">Store</th>
                  <th className="py-3 px-4">Source</th>
                  <th className="py-3 px-4">Note</th>
                  <th className="py-3 px-4 text-right">Recorded Price</th>
                  <th className="py-3 pl-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {sortedHistory.map((record) => (
                  <tr key={record.id} className="hover:bg-slate-800/30">
                    <td className="py-3 pr-4 font-mono-tabular text-slate-200">{record.date}</td>
                    <td className="py-3 px-4 text-slate-300">{record.storeName}</td>
                    <td className="py-3 px-4 text-xs">
                      {record.isDemoData ? (
                        <span className="font-medium text-amber-400/90">DEMO DATA</span>
                      ) : (
                        <span className="text-slate-400">Manual entry</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-400">
                      {record.note || '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular font-medium text-slate-100">
                      {formatPrice(record.price, record.currency, { includeCode: true })}
                    </td>
                    <td className="py-3 pl-4 text-right">
                      {sortedHistory.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => onDeleteHistoryRecord(product.id, record.id)}
                          aria-label={`Remove price record from ${record.date}`}
                          className="inline-flex h-11 w-11 sm:h-8 sm:w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-500/15 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ) : (
                        <span className="text-xs text-slate-600">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
