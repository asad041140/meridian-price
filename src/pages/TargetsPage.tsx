import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Plus, Target } from 'lucide-react';
import { formatPrice } from '../services/currency';
import { getTargetStatus } from '../services/priceAnalytics';
import type { StorageSaveResult } from '../services/storage';
import type { TrackedProduct } from '../types/priceTracker';

interface TargetsPageProps {
  products: TrackedProduct[];
  onSelectProduct: (productId: string) => void;
  onUpdateTargetPrice: (productId: string, targetPrice: number | null) => StorageSaveResult;
  onAddProduct: () => void;
}

type TargetFilter = 'all' | 'reached' | 'above' | 'unset';

export function TargetsPage({
  products,
  onSelectProduct,
  onUpdateTargetPrice,
  onAddProduct,
}: TargetsPageProps) {
  const [filter, setFilter] = useState<TargetFilter>('all');
  const [draftTargets, setDraftTargets] = useState<Record<string, string>>({});
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [rowSaved, setRowSaved] = useState<Record<string, boolean>>({});
  const prevTargetsRef = useRef<Map<string, number | null>>(new Map());

  useEffect(() => {
    const prevTargets = prevTargetsRef.current;
    const nextTargets = new Map<string, number | null>();
    const changedOrRemovedIds = new Set<string>();

    for (const product of products) {
      nextTargets.set(product.id, product.targetPrice);
      if (prevTargets.has(product.id) && prevTargets.get(product.id) !== product.targetPrice) {
        changedOrRemovedIds.add(product.id);
      }
    }
    for (const id of prevTargets.keys()) {
      if (!nextTargets.has(id)) {
        changedOrRemovedIds.add(id);
      }
    }
    prevTargetsRef.current = nextTargets;

    if (changedOrRemovedIds.size > 0) {
      setDraftTargets((prev) => {
        let modified = false;
        const next = { ...prev };
        for (const id of changedOrRemovedIds) {
          if (id in next) {
            delete next[id];
            modified = true;
          }
        }
        return modified ? next : prev;
      });
      setRowErrors((prev) => {
        let modified = false;
        const next = { ...prev };
        for (const id of changedOrRemovedIds) {
          if (id in next) {
            delete next[id];
            modified = true;
          }
        }
        return modified ? next : prev;
      });
    }
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const status = getTargetStatus(product);
      if (filter === 'reached') return status.hasTarget && status.reached;
      if (filter === 'above') return status.hasTarget && !status.reached;
      if (filter === 'unset') return !status.hasTarget;
      return true;
    });
  }, [products, filter]);

  const handleSaveInlineTarget = (product: TrackedProduct) => {
    const raw =
      draftTargets[product.id] !== undefined
        ? draftTargets[product.id]
        : product.targetPrice !== null
          ? String(product.targetPrice)
          : '';

    const clearDraftAndError = (productId: string) => {
      setDraftTargets((prev) => {
        if (!(productId in prev)) return prev;
        const next = { ...prev };
        delete next[productId];
        return next;
      });
      setRowErrors((prev) => {
        if (!(productId in prev)) return prev;
        const next = { ...prev };
        delete next[productId];
        return next;
      });
    };

    const trimmed = raw.trim();
    if (trimmed === '') {
      clearDraftAndError(product.id);
      const saveResult = onUpdateTargetPrice(product.id, null);
      if (saveResult.ok) {
        setRowSaved((prev) => ({ ...prev, [product.id]: true }));
      } else {
        setRowErrors((prev) => ({
          ...prev,
          [product.id]: 'Updated in memory only — LocalStorage failed to save.',
        }));
      }
      return;
    }

    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setRowSaved((prev) => {
        if (!(product.id in prev)) return prev;
        const next = { ...prev };
        delete next[product.id];
        return next;
      });
      setRowErrors((prev) => ({
        ...prev,
        [product.id]: 'Enter a valid positive number.',
      }));
      return;
    }

    clearDraftAndError(product.id);
    const saveResult = onUpdateTargetPrice(product.id, parsed);
    if (saveResult.ok) {
      setRowSaved((prev) => ({ ...prev, [product.id]: true }));
    } else {
      setRowErrors((prev) => ({
        ...prev,
        [product.id]: 'Updated in memory only — LocalStorage failed to save.',
      }));
    }
  };

  if (products.length === 0) {
    return (
      <div className="flex min-h-[340px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-[#111827]/70 p-8 text-center">
        <Target className="h-7 w-7 text-slate-500" />
        <h2 className="mt-3 text-lg font-semibold text-slate-100">No target prices configured</h2>
        <p className="mt-1.5 max-w-md text-sm text-slate-400">
          Add a product with a desired target price to monitor when recorded prices reach your goal.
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
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800/80 bg-[#111827] p-5">
        <div>
          <h2 className="text-base font-semibold text-slate-100">Target Price Thresholds</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Track how far each product sits from your desired purchase price
          </p>
        </div>

        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#0B0F17] p-1"
          role="group"
          aria-label="Filter target status"
        >
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'reached', label: 'Target Reached' },
              { id: 'above', label: 'Above Target' },
              { id: 'unset', label: 'No Target' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[40px] sm:min-h-[32px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-slate-800/80 bg-[#111827] p-6">
        {filteredProducts.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-400">
            No products match this target filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800/80 text-xs font-medium text-slate-400">
                  <th className="py-3 pr-4">Product</th>
                  <th className="py-3 px-4 text-right">Current Price</th>
                  <th className="py-3 px-4">Desired Target</th>
                  <th className="py-3 px-4 text-right">Difference</th>
                  <th className="py-3 pl-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filteredProducts.map((product) => {
                  const status = getTargetStatus(product);
                  const inputValue =
                    draftTargets[product.id] !== undefined
                      ? draftTargets[product.id]
                      : product.targetPrice !== null
                        ? String(product.targetPrice)
                        : '';
                  const err = rowErrors[product.id];

                  return (
                    <tr key={product.id} className="hover:bg-slate-800/30">
                      <td className="py-3.5 pr-4">
                        <button
                          type="button"
                          onClick={() => onSelectProduct(product.id)}
                          className="font-medium text-slate-100 hover:text-blue-400 text-left"
                        >
                          {product.name}
                        </button>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
                          <span>{product.storeName}</span>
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

                      <td className="py-3.5 px-4 text-right font-mono-tabular font-semibold text-slate-100">
                        {formatPrice(product.currentPrice, product.currency)}
                      </td>

                      <td className="py-3.5 px-4">
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleSaveInlineTarget(product);
                          }}
                          className="flex items-center gap-2"
                        >
                          <input
                            type="number"
                            step="any"
                            min="0.01"
                            value={inputValue}
                            onChange={(e) => {
                              setDraftTargets((prev) => ({
                                ...prev,
                                [product.id]: e.target.value,
                              }));
                              setRowSaved((prev) => {
                                if (!(product.id in prev)) return prev;
                                const next = { ...prev };
                                delete next[product.id];
                                return next;
                              });
                            }}
                            placeholder="Set target"
                            aria-label={`Target price for ${product.name}`}
                            className="font-mono-tabular min-h-[40px] sm:min-h-[34px] w-28 rounded-lg border border-slate-700/80 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="min-h-[40px] sm:min-h-[34px] rounded-md border border-slate-700 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
                          >
                            Save
                          </button>
                        </form>
                        {err && <p className="mt-1 text-[11px] text-rose-400">{err}</p>}
                        {!err && rowSaved[product.id] && (
                          <p className="mt-1 text-[11px] text-emerald-400" role="status">
                            Target saved.
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono-tabular">
                        {!status.hasTarget ? (
                          <span className="text-xs text-slate-500">—</span>
                        ) : status.reached ? (
                          <span className="text-xs font-medium text-emerald-400">
                            -{formatPrice(Math.abs(status.difference), product.currency)} (
                            {Math.abs(status.percentAway).toFixed(1)}% below)
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-amber-300">
                            +{formatPrice(status.difference, product.currency)} (
                            {status.percentAway.toFixed(1)}% above)
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 pl-4 text-right">
                        {!status.hasTarget ? (
                          <span className="text-xs text-slate-500">Not set</span>
                        ) : status.reached ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Target Reached
                          </span>
                        ) : (
                          <span className="text-xs text-slate-300">Monitoring</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
