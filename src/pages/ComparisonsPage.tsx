import { useMemo, useState } from 'react';
import { ArrowRight, Plus } from 'lucide-react';
import { StoreComparisonChart } from '../components/StoreComparisonChart';
import { CURRENCY_LIST, formatPrice } from '../services/currency';
import { getNormalizedStoreOffers } from '../services/priceAnalytics';
import type { CurrencyCode, StoreOffer, TrackedProduct } from '../types/priceTracker';

interface ComparisonsPageProps {
  products: TrackedProduct[];
  onSelectProduct: (productId: string) => void;
  onAddStoreOffer: (product: TrackedProduct) => void;
  onEditStoreOffer: (product: TrackedProduct, offer: StoreOffer) => void;
  onDeleteStoreOffer: (product: TrackedProduct, offer: StoreOffer) => void;
  onAddProduct: () => void;
}

export function ComparisonsPage({
  products,
  onSelectProduct,
  onAddStoreOffer,
  onEditStoreOffer,
  onDeleteStoreOffer,
  onAddProduct,
}: ComparisonsPageProps) {
  const [selectedId, setSelectedId] = useState<string>('');
  const [currencyOverride, setCurrencyOverride] = useState<'NATIVE' | CurrencyCode>('NATIVE');

  const activeProduct = useMemo(() => {
    if (products.length === 0) return null;
    return products.find((p) => p.id === selectedId) ?? products[0];
  }, [products, selectedId]);

  const comparisonCurrency: CurrencyCode =
    activeProduct && currencyOverride === 'NATIVE'
      ? activeProduct.currency
      : currencyOverride === 'NATIVE'
        ? 'USD'
        : currencyOverride;

  if (products.length === 0) {
    return (
      <div className="flex min-h-[340px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-[#111827]/70 p-8 text-center">
        <h2 className="text-lg font-semibold text-slate-100">No products available to compare</h2>
        <p className="mt-1.5 max-w-md text-sm text-slate-400">
          Add a product and record prices across multiple retailers to compare store offers side by side.
        </p>
        <button
          type="button"
          onClick={onAddProduct}
          className="mt-5 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
        >
          <Plus className="h-4 w-4" />
          Add Product
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {activeProduct && (
        <section className="rounded-xl border border-slate-800/80 bg-[#111827] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/80 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Cross-Store Price Comparison
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Compare recorded store prices for a single product without mixing un-converted currencies
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Select product to compare stores"
                value={activeProduct.id}
                onChange={(e) => setSelectedId(e.target.value)}
                className="max-w-[260px] rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name} ({product.currency})
                  </option>
                ))}
              </select>

              <select
                aria-label="Display currency for comparison"
                value={currencyOverride}
                onChange={(e) =>
                  setCurrencyOverride(e.target.value as 'NATIVE' | CurrencyCode)
                }
                className="rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3 py-2 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                <option value="NATIVE">
                  Product Currency ({activeProduct.currency})
                </option>
                {CURRENCY_LIST.map((curr) => (
                  <option key={curr.code} value={curr.code}>
                    Convert to {curr.code} (Ref. FX)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-5">
            <StoreComparisonChart
              product={activeProduct}
              comparisonCurrency={comparisonCurrency}
              onAddStoreOffer={() => onAddStoreOffer(activeProduct)}
              onEditStoreOffer={(offer) => onEditStoreOffer(activeProduct, offer)}
              onDeleteStoreOffer={(offer) => onDeleteStoreOffer(activeProduct, offer)}
              height={280}
            />
          </div>
        </section>
      )}

      {/* Matrix of All Products & Their Cheapest Stores */}
      <section className="rounded-xl border border-slate-800/80 bg-[#111827] p-6">
        <div className="border-b border-slate-800/80 pb-4">
          <h2 className="text-base font-semibold text-slate-100">
            Cheapest Recorded Store by Product
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Each row is evaluated in its own native currency
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800/80 text-xs font-medium text-slate-400">
                <th className="py-3 pr-4">Product</th>
                <th className="py-3 px-4">Stores Tracked</th>
                <th className="py-3 px-4">Cheapest Store</th>
                <th className="py-3 px-4 text-right">Lowest Recorded Price</th>
                <th className="py-3 pl-4 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {products.map((product) => {
                const { offers, cheapestOffer } = getNormalizedStoreOffers(
                  product,
                  product.currency
                );
                return (
                  <tr key={product.id} className="hover:bg-slate-800/30">
                    <td className="py-3 pr-4">
                      <div className="font-medium text-slate-100">{product.name}</div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
                        <span className="font-mono-tabular">{product.currency}</span>
                        {product.isDemoData && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-400/90">DEMO DATA</span>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-slate-300">
                      {offers.length}
                    </td>
                    <td className="py-3 px-4 text-slate-200">
                      {cheapestOffer ? cheapestOffer.storeName : product.storeName}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-emerald-400">
                      {cheapestOffer
                        ? formatPrice(cheapestOffer.convertedPrice, product.currency, {
                            includeCode: true,
                          })
                        : formatPrice(product.currentPrice, product.currency, {
                            includeCode: true,
                          })}
                    </td>
                    <td className="py-3 pl-4 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectProduct(product.id)}
                        className="inline-flex min-h-[40px] sm:min-h-0 items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
                      >
                        Open
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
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
