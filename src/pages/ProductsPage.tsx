import { useMemo, useState } from 'react';
import { Plus, Search, SlidersHorizontal } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { CURRENCY_LIST } from '../services/currency';
import {
  filterProductsBySearchAndCriteria,
  hasMultipleCurrencies,
  sortProducts,
  type ProductSortOption,
  type ProductTrendFilter,
} from '../services/priceAnalytics';
import type { CurrencyCode, TrackedProduct } from '../types/priceTracker';

interface ProductsPageProps {
  products: TrackedProduct[];
  onSelectProduct: (productId: string) => void;
  onAddProduct: () => void;
  onEditProduct: (product: TrackedProduct) => void;
  onDeleteProduct: (product: TrackedProduct) => void;
  onLogPrice: (product: TrackedProduct) => void;
}

export function ProductsPage({
  products,
  onSelectProduct,
  onAddProduct,
  onEditProduct,
  onDeleteProduct,
  onLogPrice,
}: ProductsPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState<CurrencyCode | 'ALL'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [trendFilter, setTrendFilter] = useState<ProductTrendFilter>('all');
  const [sortBy, setSortBy] = useState<ProductSortOption>('updated');

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const product of products) {
      if (product.category) set.add(product.category);
    }
    return Array.from(set).sort();
  }, [products]);

  const filteredUnsorted = useMemo(
    () =>
      filterProductsBySearchAndCriteria(products, {
        searchQuery,
        currencyFilter,
        categoryFilter,
        trendFilter,
      }),
    [products, searchQuery, currencyFilter, categoryFilter, trendFilter]
  );

  const hasMixedFilteredCurrencies = useMemo(
    () => hasMultipleCurrencies(filteredUnsorted),
    [filteredUnsorted]
  );

  const { items: filteredProducts, usedReferenceConversion } = useMemo(
    () => sortProducts(filteredUnsorted, sortBy, 'USD'),
    [filteredUnsorted, sortBy]
  );

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    currencyFilter !== 'ALL' ||
    categoryFilter !== 'ALL' ||
    trendFilter !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setCurrencyFilter('ALL');
    setCategoryFilter('ALL');
    setTrendFilter('all');
  };

  return (
    <div className="space-y-6">
      {/* Search and Filter Bar */}
      <section className="rounded-xl border border-slate-800/80 bg-[#111827] p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by product, store, category, currency, or notes..."
              aria-label="Search tracked products"
              className="w-full rounded-lg border border-slate-700/80 bg-[#0B0F17] py-2.5 pr-4 pl-10 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter by currency"
              value={currencyFilter}
              onChange={(e) => setCurrencyFilter(e.target.value as CurrencyCode | 'ALL')}
              className="min-h-[44px] sm:min-h-[40px] rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3 py-2 text-xs font-medium text-slate-200 focus:border-blue-500 focus:outline-none"
            >
              <option value="ALL">All Currencies</option>
              {CURRENCY_LIST.map((curr) => (
                <option key={curr.code} value={curr.code}>
                  {curr.code} ({curr.symbol})
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="min-h-[44px] sm:min-h-[40px] rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3 py-2 text-xs font-medium text-slate-200 focus:border-blue-500 focus:outline-none"
            >
              <option value="ALL">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort products"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as ProductSortOption)}
              className="min-h-[44px] sm:min-h-[40px] rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3 py-2 text-xs font-medium text-slate-200 focus:border-blue-500 focus:outline-none"
            >
              <option value="updated">Recently Updated</option>
              <option value="name">Name (A–Z)</option>
              <option value="price_asc">
                {hasMixedFilteredCurrencies
                  ? 'Price Equiv. (USD Low–High, Ref. FX)'
                  : 'Native Price (Low–High)'}
              </option>
              <option value="price_desc">
                {hasMixedFilteredCurrencies
                  ? 'Price Equiv. (USD High–Low, Ref. FX)'
                  : 'Native Price (High–Low)'}
              </option>
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3.5">
          <div
            className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#0B0F17] p-1"
            role="group"
            aria-label="Filter by price movement"
          >
            {(
              [
                { id: 'all', label: 'All Items' },
                { id: 'decreased', label: 'Price Drops' },
                { id: 'increased', label: 'Price Increases' },
                { id: 'target_reached', label: 'Target Reached' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTrendFilter(tab.id)}
                className={`min-h-[40px] sm:min-h-[32px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  trendFilter === tab.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
            {usedReferenceConversion && (
              <span className="text-amber-300/90">
                Sorted by USD equivalent (Ref. FX)
              </span>
            )}
            <span className="font-mono-tabular">
              Showing {filteredProducts.length} of {products.length}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="font-medium text-blue-400 hover:text-blue-300"
              >
                Reset filters
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Product Grid or Empty States */}
      {products.length === 0 ? (
        <div className="flex min-h-[340px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-[#111827]/70 p-8 text-center">
          <h2 className="text-lg font-semibold text-slate-100">Your product watchlist is empty</h2>
          <p className="mt-1.5 max-w-md text-sm text-slate-400">
            Add a product URL, store name, currency, and current price to track price changes over time.
          </p>
          <button
            type="button"
            onClick={onAddProduct}
            className="mt-5 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500"
          >
            <Plus className="h-4 w-4" />
            Add Product
          </button>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="flex min-h-[280px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-[#111827]/70 p-8 text-center">
          <SlidersHorizontal className="h-6 w-6 text-slate-500" />
          <h2 className="mt-3 text-base font-semibold text-slate-100">
            No products match your current filters
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Try clearing your search query or switching currency and trend filters.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 min-h-[38px] rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            Reset All Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filteredProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              onSelect={onSelectProduct}
              onLogPrice={onLogPrice}
              onEdit={onEditProduct}
              onDelete={onDeleteProduct}
            />
          ))}
        </div>
      )}
    </div>
  );
}
