import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Pencil,
  PlusCircle,
  Trash2,
} from 'lucide-react';
import { formatPrice } from '../services/currency';
import { getProductPriceDelta, getTargetStatus } from '../services/priceAnalytics';
import type { TrackedProduct } from '../types/priceTracker';
import { ProductThumbnail } from './ProductThumbnail';

interface ProductCardProps {
  product: TrackedProduct;
  onSelect: (productId: string) => void;
  onLogPrice: (product: TrackedProduct) => void;
  onEdit: (product: TrackedProduct) => void;
  onDelete: (product: TrackedProduct) => void;
}

export function ProductCard({
  product,
  onSelect,
  onLogPrice,
  onEdit,
  onDelete,
}: ProductCardProps) {
  const { delta, percent, direction } = getProductPriceDelta(product);
  const target = getTargetStatus(product);

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-slate-800/80 bg-[#111827] transition-colors duration-200 hover:border-slate-700">
      <button
        type="button"
        onClick={() => onSelect(product.id)}
        className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
      >
        <ProductThumbnail
          name={product.name}
          category={product.category}
          imageUrl={product.imageUrl}
          className="aspect-[4/3] w-full border-b border-slate-800/80"
        />
      </button>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="truncate font-medium text-slate-300">{product.storeName}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular shrink-0">{product.currency}</span>
          {product.isDemoData && (
            <>
              <span aria-hidden="true">·</span>
              <span className="shrink-0 font-medium text-amber-400/90">DEMO DATA</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => onSelect(product.id)}
          className="mt-2 text-left focus-visible:outline-none focus-visible:underline"
        >
          <h3 className="line-clamp-2 text-base font-semibold leading-snug text-slate-100 transition-colors group-hover:text-blue-400">
            {product.name}
          </h3>
        </button>

        <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-slate-800/70 pt-3.5">
          <div>
            <div className="font-mono-tabular text-xl font-semibold text-slate-50">
              {formatPrice(product.currentPrice, product.currency)}
            </div>
            <div className="mt-0.5 text-xs text-slate-400">
              {product.storeOffers.length} store{product.storeOffers.length === 1 ? '' : 's'} tracked
            </div>
          </div>

          <div className="text-right">
            {direction === 'down' && (
              <div className="inline-flex items-center gap-1 font-mono-tabular text-xs font-medium text-emerald-400">
                <ArrowDownRight className="h-3.5 w-3.5" />
                <span>
                  {formatPrice(Math.abs(delta), product.currency)} ({Math.abs(percent).toFixed(1)}%)
                </span>
              </div>
            )}
            {direction === 'up' && (
              <div className="inline-flex items-center gap-1 font-mono-tabular text-xs font-medium text-rose-400">
                <ArrowUpRight className="h-3.5 w-3.5" />
                <span>
                  +{formatPrice(delta, product.currency)} (+{percent.toFixed(1)}%)
                </span>
              </div>
            )}
            {direction === 'flat' && (
              <span className="text-xs text-slate-500">No recent change</span>
            )}

            {target.hasTarget && target.targetPrice !== null && (
              <div className="mt-1 flex items-center justify-end gap-1 text-xs">
                {target.reached ? (
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Target reached
                  </span>
                ) : (
                  <span className="font-mono-tabular text-slate-400">
                    Target {formatPrice(target.targetPrice, product.currency)}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-800/70 pt-3.5">
          <button
            type="button"
            onClick={() => onSelect(product.id)}
            className="min-h-[44px] sm:min-h-[36px] rounded-lg bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-100 transition-colors hover:bg-slate-700/80 whitespace-nowrap"
          >
            View Analytics
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onLogPrice(product)}
              title="Log price update"
              aria-label={`Log new price for ${product.name}`}
              className="inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-800 hover:text-blue-400"
            >
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onEdit(product)}
              title="Edit product"
              aria-label={`Edit ${product.name}`}
              className="inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(product)}
              title="Delete product"
              aria-label={`Delete ${product.name}`}
              className="inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-500/15 hover:text-rose-400"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
