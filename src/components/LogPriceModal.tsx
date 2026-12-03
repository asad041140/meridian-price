import { useEffect, useRef, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { formatPrice } from '../services/currency';
import { formatLocalDate, parseLocalDate } from '../services/priceAnalytics';
import type { TrackedProduct } from '../types/priceTracker';

interface LogPriceModalProps {
  isOpen: boolean;
  product: TrackedProduct | null;
  onClose: () => void;
  onSubmit: (payload: {
    productId: string;
    price: number;
    date: string;
    storeName: string;
    note?: string;
  }) => void;
}

export function LogPriceModal({
  isOpen,
  product,
  onClose,
  onSubmit,
}: LogPriceModalProps) {
  const [price, setPrice] = useState('');
  const [date, setDate] = useState('');
  const [storeName, setStoreName] = useState('');
  const [note, setNote] = useState('');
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
    setPrice(String(product.currentPrice));
    setDate(formatLocalDate());
    setStoreName(product.storeName);
    setNote('');
    setError(null);
  }, [isOpen, product]);

  if (!isOpen || !product) {
    return null;
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const parsedPrice = Number(price);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setError('Price must be a valid positive number.');
      return;
    }

    const parsedDate = parseLocalDate(date);
    if (!parsedDate) {
      setError('Please select a valid observation date.');
      return;
    }
    const todayLocal = parseLocalDate(formatLocalDate());
    if (todayLocal && parsedDate.getTime() > todayLocal.getTime()) {
      setError('Observation date cannot be in the future.');
      return;
    }

    const trimmedStore = storeName.trim();
    if (!trimmedStore) {
      setError('Store name is required.');
      return;
    }

    onSubmit({
      productId: product.id,
      price: parsedPrice,
      date,
      storeName: trimmedStore,
      note: note.trim() || undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="log-price-title"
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
          <h2 id="log-price-title" className="text-base font-semibold text-slate-100">
            Log Manual Price Record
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
            <div className="mt-0.5 font-mono-tabular text-xs text-slate-400">
              Current recorded price:{' '}
              {formatPrice(product.currentPrice, product.currency, { includeCode: true })}
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="log-price-value" className="block text-xs font-medium text-slate-300">
                Observed Price ({product.currency})
              </label>
              <input
                id="log-price-value"
                type="number"
                step="any"
                min="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="font-mono-tabular mt-1.5 w-full rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                required
              />
            </div>

            <div>
              <label htmlFor="log-price-date" className="block text-xs font-medium text-slate-300">
                Date
              </label>
              <input
                id="log-price-date"
                type="date"
                value={date}
                max={formatLocalDate()}
                onChange={(e) => setDate(e.target.value)}
                className="font-mono-tabular mt-1.5 w-full rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="log-price-store" className="block text-xs font-medium text-slate-300">
              Store Name
            </label>
            <input
              id="log-price-store"
              type="text"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-700/80 bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              required
            />
          </div>

          <div>
            <label htmlFor="log-price-note" className="block text-xs font-medium text-slate-300">
              Note (Optional)
            </label>
            <input
              id="log-price-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Holiday discount, coupon applied"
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
              Save Price Record
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
