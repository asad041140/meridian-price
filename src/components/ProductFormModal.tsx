import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { CURRENCY_LIST } from '../services/currency';
import {
  findDuplicateProductsByUrl,
  ManualEntryProvider,
  validateImageUrl,
} from '../services/priceProvider';
import type { CurrencyCode, ProductFormInput, TrackedProduct } from '../types/priceTracker';

interface ProductFormModalProps {
  isOpen: boolean;
  editingProduct: TrackedProduct | null;
  existingProducts?: readonly TrackedProduct[];
  onClose: () => void;
  onSubmit: (input: ProductFormInput) => void;
}

const CATEGORIES = [
  'Audio',
  'Computing',
  'Displays',
  'Kitchen',
  'Home Appliances',
  'Peripherals',
  'Photography',
  'Mobile & Tablets',
  'Other',
];

export function ProductFormModal({
  isOpen,
  editingProduct,
  existingProducts = [],
  onClose,
  onSubmit,
}: ProductFormModalProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Audio');
  const [productUrl, setProductUrl] = useState('');
  const [storeName, setStoreName] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [currentPrice, setCurrentPrice] = useState('');
  const [targetPrice, setTargetPrice] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [allowDuplicateUrl, setAllowDuplicateUrl] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const backdropPointerDownRef = useRef(false);

  const duplicateMatches = useMemo(
    () => findDuplicateProductsByUrl(existingProducts, productUrl, editingProduct?.id),
    [existingProducts, productUrl, editingProduct?.id]
  );

  useDialogFocus({
    isOpen,
    containerRef: dialogRef,
    onClose,
  });

  useEffect(() => {
    if (!isOpen) return;
    if (editingProduct) {
      setName(editingProduct.name);
      setCategory(editingProduct.category || 'Other');
      setProductUrl(editingProduct.productUrl);
      setStoreName(editingProduct.storeName);
      setCurrency(editingProduct.currency);
      setCurrentPrice(String(editingProduct.currentPrice));
      setTargetPrice(
        editingProduct.targetPrice !== null ? String(editingProduct.targetPrice) : ''
      );
      setImageUrl(editingProduct.imageUrl ?? '');
      setNotes(editingProduct.notes ?? '');
    } else {
      setName('');
      setCategory('Audio');
      setProductUrl('');
      setStoreName('');
      setCurrency('USD');
      setCurrentPrice('');
      setTargetPrice('');
      setImageUrl('');
      setNotes('');
    }
    setAllowDuplicateUrl(false);
    setError(null);
  }, [editingProduct, isOpen]);

  if (!isOpen) {
    return null;
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setError('Product name must be at least 2 characters.');
      return;
    }

    const urlCheck = ManualEntryProvider.validateProductUrl(productUrl);
    if (!urlCheck.valid || !urlCheck.normalizedUrl) {
      setError(urlCheck.error ?? 'Invalid product URL.');
      return;
    }

    if (duplicateMatches.length > 0 && !allowDuplicateUrl) {
      setError(
        `Duplicate product URL detected (${duplicateMatches[0].name} at ${duplicateMatches[0].storeName}). Confirm below if you still want to save a separate entry.`
      );
      return;
    }

    const trimmedStore = storeName.trim();
    if (!trimmedStore) {
      setError('Store name is required.');
      return;
    }

    const parsedPrice = Number(currentPrice);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setError('Current price must be a positive number.');
      return;
    }

    let parsedTarget: number | null = null;
    if (targetPrice.trim() !== '') {
      const targetNum = Number(targetPrice);
      if (!Number.isFinite(targetNum) || targetNum <= 0) {
        setError('Target price must be a positive number or left blank.');
        return;
      }
      parsedTarget = targetNum;
    }

    const imgCheck = validateImageUrl(imageUrl);
    if (!imgCheck.valid) {
      setError(imgCheck.error ?? 'Invalid image URL.');
      return;
    }

    const currencyLocked =
      Boolean(editingProduct) &&
      (editingProduct!.priceHistory.length > 0 || editingProduct!.storeOffers.length > 0);
    const effectiveCurrency = currencyLocked ? editingProduct!.currency : currency;

    onSubmit({
      name: trimmedName,
      category,
      productUrl: urlCheck.normalizedUrl,
      storeName: trimmedStore,
      currency: effectiveCurrency,
      currentPrice: parsedPrice,
      targetPrice: parsedTarget,
      imageUrl: imgCheck.normalizedUrl,
      notes: notes.trim() || undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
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
        className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-800 bg-[#111827] shadow-2xl focus:outline-none"
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <h2 id="product-modal-title" className="text-lg font-semibold text-slate-100">
            {editingProduct ? 'Edit Tracked Product' : 'Add Product to Track'}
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
          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="product-name" className="block text-xs font-medium text-slate-300">
              Product Name
            </label>
            <input
              id="product-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Sony WH-1000XM5 Wireless Headphones"
              className="mt-1.5 w-full rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="product-store" className="block text-xs font-medium text-slate-300">
                Primary Store Name
              </label>
              <input
                id="product-store"
                type="text"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="e.g., Amazon US"
                className="mt-1.5 w-full rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                required
              />
            </div>

            <div>
              <label htmlFor="product-category" className="block text-xs font-medium text-slate-300">
                Category
              </label>
              <select
                id="product-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                {CATEGORIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="product-url" className="block text-xs font-medium text-slate-300">
              Product URL
            </label>
            <input
              id="product-url"
              type="url"
              value={productUrl}
              onChange={(e) => {
                setProductUrl(e.target.value);
                setAllowDuplicateUrl(false);
              }}
              placeholder="https://www.amazon.com/dp/..."
              className="mt-1.5 w-full rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              required
            />
            <p className="mt-1 text-[11px] text-slate-400">
              Stored for quick reference. External websites are not automatically scraped.
            </p>
            {duplicateMatches.length > 0 && (
              <div
                role="status"
                className="mt-2.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-100"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-medium text-amber-200">
                      Matching product URL already tracked:
                    </p>
                    <p className="mt-0.5 text-amber-100/90">
                      {duplicateMatches
                        .map((item) => `${item.name} (${item.storeName})`)
                        .join(', ')}
                    </p>
                    <label className="mt-2 flex cursor-pointer items-center gap-2 text-amber-100">
                      <input
                        type="checkbox"
                        checked={allowDuplicateUrl}
                        onChange={(e) => setAllowDuplicateUrl(e.target.checked)}
                        className="h-4 w-4 rounded border-amber-500/60 bg-[#0B0F17] text-blue-600 focus:ring-blue-500"
                      />
                      <span>Add duplicate product anyway</span>
                    </label>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="product-currency" className="block text-xs font-medium text-slate-300">
                Currency
              </label>
              <select
                id="product-currency"
                value={currency}
                disabled={
                  Boolean(editingProduct) &&
                  (editingProduct!.priceHistory.length > 0 ||
                    editingProduct!.storeOffers.length > 0)
                }
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="mt-1.5 w-full rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              >
                {CURRENCY_LIST.map((curr) => (
                  <option key={curr.code} value={curr.code}>
                    {curr.code} ({curr.symbol})
                  </option>
                ))}
              </select>
              {editingProduct &&
                (editingProduct.priceHistory.length > 0 ||
                  editingProduct.storeOffers.length > 0) && (
                  <p className="mt-1 text-[11px] text-slate-400">
                    Locked to preserve existing price history accuracy.
                  </p>
                )}
            </div>

            <div>
              <label htmlFor="product-price" className="block text-xs font-medium text-slate-300">
                Current Price
              </label>
              <input
                id="product-price"
                type="number"
                step="any"
                min="0.01"
                value={currentPrice}
                onChange={(e) => setCurrentPrice(e.target.value)}
                placeholder="299.00"
                className="font-mono-tabular mt-1.5 w-full rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                required
              />
            </div>

            <div>
              <label htmlFor="product-target" className="block text-xs font-medium text-slate-300">
                Target Price (Optional)
              </label>
              <input
                id="product-target"
                type="number"
                step="any"
                min="0.01"
                value={targetPrice}
                onChange={(e) => setTargetPrice(e.target.value)}
                placeholder="250.00"
                className="font-mono-tabular mt-1.5 w-full rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="product-image" className="block text-xs font-medium text-slate-300">
              Image URL (Optional)
            </label>
            <input
              id="product-image"
              type="text"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="Leave blank for automatic category graphic"
              className="mt-1.5 w-full rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="product-notes" className="block text-xs font-medium text-slate-300">
              Notes (Optional)
            </label>
            <input
              id="product-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Variant, color, warranty, or shipping details"
              className="mt-1.5 w-full rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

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
              {editingProduct ? 'Save Changes' : 'Add Product'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
