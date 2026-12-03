import { useEffect, useRef, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { CURRENCY_LIST } from '../services/currency';
import { ManualEntryProvider } from '../services/priceProvider';
import type { CurrencyCode, StoreOffer, TrackedProduct } from '../types/priceTracker';

interface StoreOfferModalProps {
  isOpen: boolean;
  product: TrackedProduct | null;
  editingOffer?: StoreOffer | null;
  onClose: () => void;
  onSubmit: (payload: {
    productId: string;
    offerId?: string;
    storeName: string;
    storeUrl?: string;
    currency: CurrencyCode;
    currentPrice: number;
    inStock: boolean;
  }) => void;
}

export function StoreOfferModal({
  isOpen,
  product,
  editingOffer = null,
  onClose,
  onSubmit,
}: StoreOfferModalProps) {
  const [storeName, setStoreName] = useState('');
  const [storeUrl, setStoreUrl] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [currentPrice, setCurrentPrice] = useState('');
  const [inStock, setInStock] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const backdropPointerDownRef = useRef(false);

  useDialogFocus({
    isOpen: Boolean(isOpen && product),
    containerRef: dialogRef,
    onClose,
  });

  useEffect(() => {
    if (!isOpen || !product) return;
    if (editingOffer) {
      setStoreName(editingOffer.storeName);
      setStoreUrl(editingOffer.storeUrl ?? '');
      setCurrency(editingOffer.currency);
      setCurrentPrice(String(editingOffer.currentPrice));
      setInStock(editingOffer.inStock);
    } else {
      setStoreName('');
      setStoreUrl('');
      setCurrency(product.currency);
      setCurrentPrice('');
      setInStock(true);
    }
    setError(null);
  }, [isOpen, product, editingOffer]);

  if (!isOpen || !product) {
    return null;
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const trimmedStore = storeName.trim();
    if (!trimmedStore) {
      setError('Store name is required.');
      return;
    }

    if (editingOffer) {
      const collidesWithAnotherOffer = product.storeOffers.some(
        (offer) =>
          offer.id !== editingOffer.id &&
          offer.storeName.trim().toLowerCase() === trimmedStore.toLowerCase()
      );
      if (collidesWithAnotherOffer) {
        setError(`Another offer for "${trimmedStore}" already exists on this product.`);
        return;
      }
    }

    let normalizedUrl: string | undefined;
    if (storeUrl.trim()) {
      const check = ManualEntryProvider.validateProductUrl(storeUrl);
      if (!check.valid) {
        setError(check.error ?? 'Invalid store URL.');
        return;
      }
      normalizedUrl = check.normalizedUrl;
    }

    const parsedPrice = Number(currentPrice);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setError('Offer price must be a positive number.');
      return;
    }

    onSubmit({
      productId: product.id,
      ...(editingOffer ? { offerId: editingOffer.id } : {}),
      storeName: trimmedStore,
      storeUrl: normalizedUrl,
      currency,
      currentPrice: parsedPrice,
      inStock,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="store-offer-title"
      onMouseDown={(e) => {
        backdropPointerDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropPointerDownRef.current && e.target === e.currentTarget) {
          onClose();
        }
        backdropPointerDownRef.current = false;
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full max-w-md rounded-xl border border-slate-800 bg-[#111827] shadow-2xl focus:outline-none"
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <h2 id="store-offer-title" className="text-base font-semibold text-slate-100">
            {editingOffer ? 'Edit Store Offer' : 'Add Store Comparison Offer'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div className="border-b border-slate-800/80 pb-3">
            <div className="text-sm font-medium text-slate-100">{product.name}</div>
            <div className="mt-0.5 text-xs text-slate-400">
              Primary currency: {product.currency}
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="offer-store" className="block text-xs font-medium text-slate-300">
              Store Name
            </label>
            <input
              id="offer-store"
              type="text"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              placeholder="e.g., B&H Photo, Currys UK, MediaMarkt"
              className="mt-1.5 w-full rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="offer-currency" className="block text-xs font-medium text-slate-300">
                Offer Currency
              </label>
              <select
                id="offer-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="mt-1.5 w-full rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                {CURRENCY_LIST.map((curr) => (
                  <option key={curr.code} value={curr.code}>
                    {curr.code} ({curr.symbol})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="offer-price" className="block text-xs font-medium text-slate-300">
                Recorded Price
              </label>
              <input
                id="offer-price"
                type="number"
                step="any"
                min="0.01"
                value={currentPrice}
                onChange={(e) => setCurrentPrice(e.target.value)}
                placeholder="345.00"
                className="font-mono-tabular mt-1.5 w-full rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="offer-url" className="block text-xs font-medium text-slate-300">
              Store Product URL (Optional)
            </label>
            <input
              id="offer-url"
              type="url"
              value={storeUrl}
              onChange={(e) => setStoreUrl(e.target.value)}
              placeholder="https://store.example.com/product"
              className="mt-1.5 w-full rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={inStock}
              onChange={(e) => setInStock(e.target.checked)}
              className="h-4 w-4 rounded border-slate-700 bg-[#0B0F17] text-blue-600 focus:ring-blue-500"
            />
            Currently in stock at this store
          </label>

          <div className="flex items-center justify-end gap-3 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] sm:min-h-[40px] rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] sm:min-h-[40px] rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500"
            >
              {editingOffer ? 'Save Offer Changes' : 'Save Offer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
