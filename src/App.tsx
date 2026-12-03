import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Menu, Plus, X } from 'lucide-react';
import { ConfirmDialog } from './components/ConfirmDialog';
import { LogPriceModal } from './components/LogPriceModal';
import { ProductFormModal } from './components/ProductFormModal';
import { Sidebar } from './components/Sidebar';
import { StoreOfferModal } from './components/StoreOfferModal';
import { DashboardPage } from './pages/DashboardPage';
import { convertWithReferenceRate } from './services/currency';
import {
  applyManualPriceLog,
  comparePriceRecordsAsc,
  formatLocalDate,
  getTargetStatus,
  nextPriceRecordSequence,
  removeStoreOffer,
  resolveProductAfterHistoryDelete,
  upsertStoreOffer,
} from './services/priceAnalytics';
import {
  clearAllTrackerState,
  loadTrackerStateWithStatus,
  resetToDemoState,
  saveTrackerState,
  type StorageSaveResult,
} from './services/storage';
import type {
  AppView,
  CurrencyCode,
  ProductFormInput,
  StoreOffer,
  TrackedProduct,
  TrackingActivity,
} from './types/priceTracker';

const ComparisonsPage = lazy(() =>
  import('./pages/ComparisonsPage').then((m) => ({ default: m.ComparisonsPage }))
);
const DataApiPage = lazy(() =>
  import('./pages/DataApiPage').then((m) => ({ default: m.DataApiPage }))
);
const ProductDetailPage = lazy(() =>
  import('./pages/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage }))
);
const ProductsPage = lazy(() =>
  import('./pages/ProductsPage').then((m) => ({ default: m.ProductsPage }))
);
const TargetsPage = lazy(() =>
  import('./pages/TargetsPage').then((m) => ({ default: m.TargetsPage }))
);

function ViewLoadingFallback() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading view">
      <div className="h-24 animate-pulse rounded-xl border border-slate-800/80 bg-[#111827]" />
      <div className="h-80 animate-pulse rounded-xl border border-slate-800/80 bg-[#111827]" />
    </div>
  );
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const VIEW_TITLES: Record<AppView, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Price Tracker Overview',
    subtitle: 'Portfolio analytics, historical trends, and recent tracking activity',
  },
  products: {
    title: 'Tracked Products',
    subtitle: 'Manage international products, currencies, and manual price updates',
  },
  comparisons: {
    title: 'Store Comparison',
    subtitle: 'Compare recorded prices across retailers and spot the lowest offer',
  },
  targets: {
    title: 'Target Price Watchlist',
    subtitle: 'Monitor desired purchase thresholds across all currencies',
  },
  'data-api': {
    title: 'Data & API Architecture',
    subtitle: 'Local storage management, JSON backups, and authorized API readiness',
  },
  'product-detail': {
    title: 'Product Details',
    subtitle: 'Historical price chart, store offers, and tracking ledger',
  },
};

export default function App() {
  const [products, setProducts] = useState<TrackedProduct[]>([]);
  const [activities, setActivities] = useState<TrackingActivity[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Modal states
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<TrackedProduct | null>(null);
  const [logPriceTarget, setLogPriceTarget] = useState<TrackedProduct | null>(null);
  const [storeOfferTarget, setStoreOfferTarget] = useState<TrackedProduct | null>(null);
  const [editingStoreOffer, setEditingStoreOffer] = useState<StoreOffer | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    tone: 'danger' | 'neutral';
    onConfirm: () => void;
  } | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const loaded = loadTrackerStateWithStatus();
        if (loaded.source === 'demo_fallback' && loaded.errorCode === 'invalid_data') {
          setLoadError(
            loaded.errorMessage ?? 'Saved LocalStorage data failed validation.'
          );
          setStorageWarning(null);
        } else {
          setProducts(loaded.state.products);
          setActivities(loaded.state.activities);
          setLoadError(null);
          if (loaded.errorMessage) {
            setStorageWarning(loaded.errorMessage);
          } else {
            setStorageWarning(null);
          }
        }
      } catch (err) {
        setLoadError(
          err instanceof Error ? err.message : 'Unable to initialize tracker storage.'
        );
      } finally {
        setIsLoading(false);
      }
    }, 180);

    return () => window.clearTimeout(timer);
  }, []);

  const persistState = (
    nextProducts: TrackedProduct[],
    nextActivities: TrackingActivity[]
  ): StorageSaveResult => {
    setProducts(nextProducts);
    setActivities(nextActivities);
    const saveResult = saveTrackerState({
      products: nextProducts,
      activities: nextActivities,
      schemaVersion: 1,
    });
    if (!saveResult.ok) {
      setStorageWarning(
        saveResult.errorMessage ??
          'Unable to save changes to browser LocalStorage. Changes remain in memory for this session only.'
      );
    } else {
      setStorageWarning(null);
    }
    return saveResult;
  };

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? null,
    [products, selectedProductId]
  );

  const targetsReachedCount = useMemo(
    () => products.filter((p) => getTargetStatus(p).reached).length,
    [products]
  );

  const handleSelectProduct = (productId: string) => {
    setSelectedProductId(productId);
    setActiveView('product-detail');
  };

  const handleSaveProduct = (input: ProductFormInput) => {
    const nowIso = new Date().toISOString();
    const todayDate = formatLocalDate();

    if (editingProduct) {
      const hasHistoryOrOffers =
        editingProduct.priceHistory.length > 0 || editingProduct.storeOffers.length > 0;
      const effectiveCurrency = hasHistoryOrOffers
        ? editingProduct.currency
        : input.currency;
      const currencyChanged = effectiveCurrency !== editingProduct.currency;
      const priceChanged =
        Math.abs(input.currentPrice - editingProduct.currentPrice) > 0.0001 || currencyChanged;

      const updatedHistory = [...editingProduct.priceHistory];
      if (priceChanged) {
        updatedHistory.push({
          id: generateId('hist'),
          date: todayDate,
          price: input.currentPrice,
          storeName: input.storeName,
          currency: effectiveCurrency,
          note: 'Updated via product editor',
          isDemoData: false,
          recordedAt: nowIso,
          sequence: nextPriceRecordSequence(editingProduct.priceHistory),
        });
      }
      updatedHistory.sort(comparePriceRecordsAsc);

      const latestRecord =
        updatedHistory.length > 0 ? updatedHistory[updatedHistory.length - 1] : null;
      const priorRecord =
        updatedHistory.length >= 2 ? updatedHistory[updatedHistory.length - 2] : null;

      const updatedOffers = editingProduct.storeOffers.map((offer) =>
        offer.storeName.toLowerCase() === editingProduct.storeName.toLowerCase()
          ? {
              ...offer,
              storeName: input.storeName,
              storeUrl: input.productUrl,
              currency: effectiveCurrency,
              currentPrice: input.currentPrice,
              lastUpdated: todayDate,
              isDemoData: false,
            }
          : offer
      );

      const resolvedCurrentPrice = latestRecord
        ? latestRecord.currency === effectiveCurrency
          ? latestRecord.price
          : convertWithReferenceRate(
              latestRecord.price,
              latestRecord.currency,
              effectiveCurrency
            )
        : input.currentPrice;
      const priorRecordPrice = priorRecord
        ? priorRecord.currency === effectiveCurrency
          ? priorRecord.price
          : convertWithReferenceRate(
              priorRecord.price,
              priorRecord.currency,
              effectiveCurrency
            )
        : null;
      const resolvedPreviousPrice = currencyChanged
        ? null
        : priceChanged
          ? priorRecordPrice !== null
            ? priorRecordPrice
            : editingProduct.currentPrice
          : editingProduct.previousPrice;

      const updatedProduct: TrackedProduct = {
        ...editingProduct,
        name: input.name,
        category: input.category,
        productUrl: input.productUrl,
        storeName: input.storeName,
        currency: effectiveCurrency,
        previousPrice: resolvedPreviousPrice,
        currentPrice: resolvedCurrentPrice,
        targetPrice: input.targetPrice,
        imageUrl: input.imageUrl,
        notes: input.notes,
        isDemoData: false,
        updatedAt: nowIso,
        priceHistory: updatedHistory,
        storeOffers: updatedOffers,
      };

      const nextProducts = products.map((p) =>
        p.id === editingProduct.id ? updatedProduct : p
      );

      let nextActivities = activities;
      if (priceChanged && !currencyChanged) {
        const reachedTarget =
          input.targetPrice !== null && resolvedCurrentPrice <= input.targetPrice;
        const type = reachedTarget
          ? 'target_reached'
          : resolvedCurrentPrice < editingProduct.currentPrice
            ? 'price_drop'
            : 'price_increase';
        nextActivities = [
          {
            id: generateId('act'),
            productId: updatedProduct.id,
            productName: updatedProduct.name,
            type,
            storeName: updatedProduct.storeName,
            currency: updatedProduct.currency,
            price: updatedProduct.currentPrice,
            previousPrice: editingProduct.currentPrice,
            timestamp: nowIso,
            isDemoData: false,
          },
          ...activities,
        ];
      }

      persistState(nextProducts, nextActivities);
      setEditingProduct(null);
      setProductModalOpen(false);
      return;
    }

    const newId = generateId('prod');
    const newProduct: TrackedProduct = {
      id: newId,
      name: input.name,
      category: input.category,
      productUrl: input.productUrl,
      storeName: input.storeName,
      currency: input.currency,
      currentPrice: input.currentPrice,
      previousPrice: null,
      targetPrice: input.targetPrice,
      imageUrl: input.imageUrl,
      notes: input.notes,
      isDemoData: false,
      createdAt: nowIso,
      updatedAt: nowIso,
      priceHistory: [
        {
          id: generateId('hist'),
          date: todayDate,
          price: input.currentPrice,
          storeName: input.storeName,
          currency: input.currency,
          note: 'Initial tracked price',
          isDemoData: false,
          recordedAt: nowIso,
          sequence: 1,
        },
      ],
      storeOffers: [
        {
          id: generateId('offer'),
          storeName: input.storeName,
          storeUrl: input.productUrl,
          currency: input.currency,
          currentPrice: input.currentPrice,
          lastUpdated: todayDate,
          inStock: true,
          isDemoData: false,
        },
      ],
    };

    const reachedOnCreate =
      input.targetPrice !== null && input.currentPrice <= input.targetPrice;

    const nextActivity: TrackingActivity = {
      id: generateId('act'),
      productId: newId,
      productName: newProduct.name,
      type: reachedOnCreate ? 'target_reached' : 'product_added',
      storeName: newProduct.storeName,
      currency: newProduct.currency,
      price: newProduct.currentPrice,
      timestamp: nowIso,
      isDemoData: false,
    };

    persistState([newProduct, ...products], [nextActivity, ...activities]);
    setProductModalOpen(false);
  };

  const handleLogPriceSubmit = (payload: {
    productId: string;
    price: number;
    date: string;
    storeName: string;
    note?: string;
  }) => {
    const nowIso = new Date().toISOString();
    const targetProduct = products.find((p) => p.id === payload.productId);
    if (!targetProduct) return;

    const { updatedProduct, newActivity } = applyManualPriceLog(targetProduct, {
      recordId: generateId('hist'),
      activityId: generateId('act'),
      fallbackOfferId: generateId('offer'),
      price: payload.price,
      date: payload.date,
      storeName: payload.storeName,
      note: payload.note,
      recordedAtIso: nowIso,
    });

    const nextProducts = products.map((p) =>
      p.id === targetProduct.id ? updatedProduct : p
    );
    persistState(nextProducts, [newActivity, ...activities]);
    setLogPriceTarget(null);
  };

  const handleSaveStoreOfferSubmit = (payload: {
    productId: string;
    offerId?: string;
    storeName: string;
    storeUrl?: string;
    currency: CurrencyCode;
    currentPrice: number;
    inStock: boolean;
  }) => {
    const nowIso = new Date().toISOString();
    const todayDate = formatLocalDate();
    const targetProduct = products.find((p) => p.id === payload.productId);
    if (!targetProduct) return;

    const nextOffers = upsertStoreOffer(targetProduct.storeOffers, {
      id: generateId('offer'),
      offerId: payload.offerId,
      storeName: payload.storeName,
      storeUrl: payload.storeUrl,
      currency: payload.currency,
      currentPrice: payload.currentPrice,
      inStock: payload.inStock,
      lastUpdated: todayDate,
    });

    const updatedProduct: TrackedProduct = {
      ...targetProduct,
      updatedAt: nowIso,
      storeOffers: nextOffers,
    };

    const nextActivities = payload.offerId
      ? activities
      : [
          {
            id: generateId('act'),
            productId: targetProduct.id,
            productName: targetProduct.name,
            type: 'store_offer_added' as const,
            storeName: payload.storeName,
            currency: payload.currency,
            price: payload.currentPrice,
            timestamp: nowIso,
            isDemoData: false,
          },
          ...activities,
        ];

    const nextProducts = products.map((p) =>
      p.id === targetProduct.id ? updatedProduct : p
    );
    persistState(nextProducts, nextActivities);
    setStoreOfferTarget(null);
    setEditingStoreOffer(null);
  };

  const handleRequestDeleteStoreOffer = (product: TrackedProduct, offer: StoreOffer) => {
    setConfirmState({
      title: 'Delete Store Offer',
      message: `Remove the ${offer.storeName} store offer (${offer.currency} ${offer.currentPrice}) from "${product.name}"? Existing price history records will be preserved.`,
      confirmLabel: 'Delete Offer',
      tone: 'danger',
      onConfirm: () => {
        const nextOffers = removeStoreOffer(product.storeOffers, offer.id);
        const updatedProduct: TrackedProduct = {
          ...product,
          updatedAt: new Date().toISOString(),
          storeOffers: nextOffers,
        };
        const nextProducts = products.map((p) =>
          p.id === product.id ? updatedProduct : p
        );
        persistState(nextProducts, activities);
        setConfirmState(null);
      },
    });
  };

  const handleUpdateTargetPrice = (
    productId: string,
    targetPrice: number | null
  ): StorageSaveResult => {
    const nowIso = new Date().toISOString();
    const targetProduct = products.find((p) => p.id === productId);
    if (!targetProduct) {
      return { ok: false, errorCode: 'unknown', errorMessage: 'Product not found.' };
    }

    const updatedProduct: TrackedProduct = {
      ...targetProduct,
      targetPrice,
      updatedAt: nowIso,
    };

    const nextProducts = products.map((p) =>
      p.id === productId ? updatedProduct : p
    );

    const reached = targetPrice !== null && updatedProduct.currentPrice <= targetPrice;
    const nextActivities = reached
      ? [
          {
            id: generateId('act'),
            productId: updatedProduct.id,
            productName: updatedProduct.name,
            type: 'target_reached' as const,
            storeName: updatedProduct.storeName,
            currency: updatedProduct.currency,
            price: updatedProduct.currentPrice,
            timestamp: nowIso,
            isDemoData: false,
          },
          ...activities,
        ]
      : activities;

    return persistState(nextProducts, nextActivities);
  };

  const handleDeleteHistoryRecord = (productId: string, recordId: string) => {
    const targetProduct = products.find((p) => p.id === productId);
    if (!targetProduct) return;

    const updatedProduct = resolveProductAfterHistoryDelete(
      targetProduct,
      recordId,
      new Date().toISOString()
    );
    if (!updatedProduct) return;

    const nextProducts = products.map((p) =>
      p.id === productId ? updatedProduct : p
    );
    persistState(nextProducts, activities);
  };

  const handleRequestDeleteProduct = (product: TrackedProduct) => {
    setConfirmState({
      title: 'Delete Tracked Product',
      message: `Remove "${product.name}" and its ${product.priceHistory.length} recorded price history entries from local storage?`,
      confirmLabel: 'Delete Product',
      tone: 'danger',
      onConfirm: () => {
        const nextProducts = products.filter((p) => p.id !== product.id);
        const nextActivities = activities.filter((a) => a.productId !== product.id);
        persistState(nextProducts, nextActivities);
        if (selectedProductId === product.id) {
          setSelectedProductId(null);
          setActiveView('products');
        }
        setConfirmState(null);
      },
    });
  };

  const handleRequestResetDemo = () => {
    setConfirmState({
      title: 'Restore Demo Dataset',
      message:
        'Replace your current local product list with the built-in international DEMO DATA catalog?',
      confirmLabel: 'Restore Demo Data',
      tone: 'neutral',
      onConfirm: () => {
        const { state: restored, saveResult } = resetToDemoState();
        setProducts(restored.products);
        setActivities(restored.activities);
        setSelectedProductId(null);
        setStorageWarning(saveResult.ok ? null : (saveResult.errorMessage ?? null));
        setConfirmState(null);
      },
    });
  };

  const handleRequestClearAll = () => {
    setConfirmState({
      title: 'Clear All Local Data',
      message:
        'Remove all tracked products and activity history from local storage? You can restore demo data later from Data & API.',
      confirmLabel: 'Clear Everything',
      tone: 'danger',
      onConfirm: () => {
        const { state: cleared, saveResult } = clearAllTrackerState();
        setProducts(cleared.products);
        setActivities(cleared.activities);
        setSelectedProductId(null);
        setStorageWarning(saveResult.ok ? null : (saveResult.errorMessage ?? null));
        setConfirmState(null);
      },
    });
  };

  const headerMeta = VIEW_TITLES[activeView];

  return (
    <div className="flex min-h-screen bg-[#0B0F17] text-slate-100">
      <Sidebar
        activeView={activeView}
        onNavigate={setActiveView}
        productCount={products.length}
        targetsReachedCount={targetsReachedCount}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-800/80 bg-[#0B0F17]/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-800 text-slate-300 hover:bg-slate-800 lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold text-slate-100 sm:text-lg">
                {activeView === 'product-detail' && selectedProduct
                  ? selectedProduct.name
                  : headerMeta.title}
              </h1>
              <p className="hidden truncate text-xs text-slate-400 sm:block">
                {activeView === 'product-detail' && selectedProduct
                  ? `Products / ${selectedProduct.storeName} · ${selectedProduct.currency}`
                  : headerMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingProduct(null);
                setProductModalOpen(true);
              }}
              className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-500 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Product</span>
            </button>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="mx-auto w-full max-w-[1360px] flex-1 p-4 sm:p-6 lg:p-8">
          {storageWarning && !loadError && (
            <div
              role="alert"
              className="mb-6 flex items-start justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-100"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
                  aria-hidden="true"
                />
                <div className="leading-relaxed">
                  <span className="font-semibold text-amber-200">
                    LocalStorage persistence warning:{' '}
                  </span>
                  <span>{storageWarning}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStorageWarning(null)}
                aria-label="Dismiss storage warning"
                className="inline-flex h-10 w-10 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg text-amber-200/80 transition-colors hover:bg-amber-500/20 hover:text-amber-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {loadError ? (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm text-rose-200">
              <div className="font-semibold">Unable to load saved price data</div>
              <p className="mt-1 text-xs text-rose-200/80">{loadError}</p>
              <button
                type="button"
                onClick={() => {
                  const { state: restored, saveResult } = resetToDemoState();
                  setProducts(restored.products);
                  setActivities(restored.activities);
                  setLoadError(null);
                  setStorageWarning(
                    saveResult.ok ? null : (saveResult.errorMessage ?? null)
                  );
                }}
                className="mt-4 min-h-[44px] sm:min-h-[40px] rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-500"
              >
                Reset to Demo Data
              </button>
            </div>
          ) : (
            <>
              {activeView === 'dashboard' && (
                <DashboardPage
                  products={products}
                  activities={activities}
                  isLoading={isLoading}
                  onSelectProduct={handleSelectProduct}
                  onAddProduct={() => {
                    setEditingProduct(null);
                    setProductModalOpen(true);
                  }}
                  onLogPrice={(product) => setLogPriceTarget(product)}
                  onNavigate={setActiveView}
                />
              )}

              {activeView !== 'dashboard' && (
                <Suspense fallback={<ViewLoadingFallback />}>
                  {activeView === 'products' && (
                    <ProductsPage
                      products={products}
                      onSelectProduct={handleSelectProduct}
                      onAddProduct={() => {
                        setEditingProduct(null);
                        setProductModalOpen(true);
                      }}
                      onEditProduct={(product) => {
                        setEditingProduct(product);
                        setProductModalOpen(true);
                      }}
                      onDeleteProduct={handleRequestDeleteProduct}
                      onLogPrice={(product) => setLogPriceTarget(product)}
                    />
                  )}

                  {activeView === 'comparisons' && (
                    <ComparisonsPage
                      products={products}
                      onSelectProduct={handleSelectProduct}
                      onAddStoreOffer={(product) => {
                        setEditingStoreOffer(null);
                        setStoreOfferTarget(product);
                      }}
                      onEditStoreOffer={(product, offer) => {
                        setEditingStoreOffer(offer);
                        setStoreOfferTarget(product);
                      }}
                      onDeleteStoreOffer={handleRequestDeleteStoreOffer}
                      onAddProduct={() => {
                        setEditingProduct(null);
                        setProductModalOpen(true);
                      }}
                    />
                  )}

                  {activeView === 'targets' && (
                    <TargetsPage
                      products={products}
                      onSelectProduct={handleSelectProduct}
                      onUpdateTargetPrice={handleUpdateTargetPrice}
                      onAddProduct={() => {
                        setEditingProduct(null);
                        setProductModalOpen(true);
                      }}
                    />
                  )}

                  {activeView === 'data-api' && (
                    <DataApiPage
                      products={products}
                      activities={activities}
                      onResetDemoData={handleRequestResetDemo}
                      onClearAllData={handleRequestClearAll}
                      onImportData={(importedProducts, importedActivities) =>
                        persistState(importedProducts, importedActivities)
                      }
                    />
                  )}

                  {activeView === 'product-detail' && (
                    <ProductDetailPage
                      product={selectedProduct}
                      onBack={() => setActiveView('products')}
                      onEdit={(product) => {
                        setEditingProduct(product);
                        setProductModalOpen(true);
                      }}
                      onDelete={handleRequestDeleteProduct}
                      onLogPrice={(product) => setLogPriceTarget(product)}
                      onAddStoreOffer={(product) => {
                        setEditingStoreOffer(null);
                        setStoreOfferTarget(product);
                      }}
                      onEditStoreOffer={(product, offer) => {
                        setEditingStoreOffer(offer);
                        setStoreOfferTarget(product);
                      }}
                      onDeleteStoreOffer={handleRequestDeleteStoreOffer}
                      onUpdateTargetPrice={handleUpdateTargetPrice}
                      onDeleteHistoryRecord={handleDeleteHistoryRecord}
                    />
                  )}
                </Suspense>
              )}
            </>
          )}
        </main>
      </div>

      {/* Modals */}
      <ProductFormModal
        isOpen={productModalOpen}
        editingProduct={editingProduct}
        existingProducts={products}
        onClose={() => {
          setProductModalOpen(false);
          setEditingProduct(null);
        }}
        onSubmit={handleSaveProduct}
      />

      <LogPriceModal
        isOpen={Boolean(logPriceTarget)}
        product={logPriceTarget}
        onClose={() => setLogPriceTarget(null)}
        onSubmit={handleLogPriceSubmit}
      />

      <StoreOfferModal
        isOpen={Boolean(storeOfferTarget)}
        product={storeOfferTarget}
        editingOffer={editingStoreOffer}
        onClose={() => {
          setStoreOfferTarget(null);
          setEditingStoreOffer(null);
        }}
        onSubmit={handleSaveStoreOfferSubmit}
      />

      <ConfirmDialog
        isOpen={Boolean(confirmState)}
        title={confirmState?.title ?? ''}
        message={confirmState?.message ?? ''}
        confirmLabel={confirmState?.confirmLabel ?? 'Confirm'}
        tone={confirmState?.tone ?? 'danger'}
        onConfirm={() => confirmState?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
