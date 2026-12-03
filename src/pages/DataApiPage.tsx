import { useState, type ChangeEvent } from 'react';
import { Download, RotateCcw, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CURRENCY_LIST } from '../services/currency';
import { formatLocalDate } from '../services/priceAnalytics';
import { FUTURE_API_ADAPTERS } from '../services/priceProvider';
import {
  CURRENT_SCHEMA_VERSION,
  validateTrackerPayload,
  type StorageSaveResult,
} from '../services/storage';
import type { TrackedProduct, TrackingActivity } from '../types/priceTracker';

interface DataApiPageProps {
  products: TrackedProduct[];
  activities: TrackingActivity[];
  onResetDemoData: () => void;
  onClearAllData: () => void;
  onImportData: (products: TrackedProduct[], activities: TrackingActivity[]) => StorageSaveResult;
}

export function DataApiPage({
  products,
  activities,
  onResetDemoData,
  onClearAllData,
  onImportData,
}: DataApiPageProps) {
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    products: TrackedProduct[];
    activities: TrackingActivity[];
  } | null>(null);

  const demoCount = products.filter((p) => p.isDemoData).length;
  const userCount = products.length - demoCount;

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      schemaVersion: CURRENT_SCHEMA_VERSION,
      products,
      activities,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `meridian-price-backup-${formatLocalDate()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setFeedback({
      type: 'success',
      message: `Exported ${products.length} product(s) to JSON.`,
    });
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    setFeedback(null);
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const validation = validateTrackerPayload(parsed, { requireSchemaVersion: true });
      if (!validation.valid) {
        setFeedback({
          type: 'error',
          message: `Import rejected: ${validation.error}`,
        });
        return;
      }

      setPendingImport({
        fileName: file.name,
        products: validation.data.products,
        activities: validation.data.activities,
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message:
          error instanceof Error ? error.message : 'Unable to parse imported JSON file.',
      });
    } finally {
      event.target.value = '';
    }
  };

  const handleConfirmImport = () => {
    if (!pendingImport) return;
    const saveResult = onImportData(pendingImport.products, pendingImport.activities);
    if (saveResult.ok) {
      setFeedback({
        type: 'success',
        message: `Replaced local data with ${pendingImport.products.length} product(s) from ${pendingImport.fileName}.`,
      });
    } else {
      setFeedback({
        type: 'error',
        message: `Loaded ${pendingImport.products.length} product(s) from ${pendingImport.fileName} into memory, but could not save to LocalStorage: ${saveResult.errorMessage ?? 'storage unavailable.'}`,
      });
    }
    setPendingImport(null);
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* Local Storage & Demo Data Management */}
      <section className="rounded-xl border border-slate-800/80 bg-[#111827] p-6">
        <div className="border-b border-slate-800/80 pb-4">
          <h2 className="text-base font-semibold text-slate-100">
            Local Storage & Demo Data Controls
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            All tracked products, price records, and store offers are persisted in browser LocalStorage.
            Sample items are explicitly tagged as DEMO DATA. Importing a JSON backup replaces your
            current local dataset after confirmation (records are not merged).
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="border-b border-slate-800/70 pb-4 md:border-r md:border-b-0 md:pr-6 md:pb-0">
            <div className="text-xs text-slate-400">Stored Records</div>
            <div className="mt-1 font-mono-tabular text-2xl font-semibold text-slate-100">
              {products.length} products
            </div>
            <div className="mt-1 text-xs text-slate-400">
              {userCount} manual · {demoCount} DEMO DATA
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 md:col-span-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/60 px-4 py-2 text-xs font-medium text-slate-100 transition-colors hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export JSON Backup
            </button>

            <label className="inline-flex min-h-[44px] sm:min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/60 px-4 py-2 text-xs font-medium text-slate-100 transition-colors hover:bg-slate-800">
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Import JSON</span>
              <input
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="sr-only"
              />
            </label>

            <button
              type="button"
              onClick={onResetDemoData}
              className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Restore Demo Data
            </button>

            <button
              type="button"
              onClick={onClearAllData}
              className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs font-medium text-rose-300 transition-colors hover:bg-rose-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear All Data
            </button>
          </div>
        </div>
      </section>

      {/* Authorized API Integration Architecture */}
      <section className="rounded-xl border border-slate-800/80 bg-[#111827] p-6">
        <div className="flex items-start gap-3 border-b border-slate-800/80 pb-4">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-blue-400" />
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Data Sourcing & Authorized API Architecture
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              This application operates with manual price entries and local storage. It does not claim to
              scrape external websites, does not invent real-time prices, and stores zero secret API keys
              in frontend code. The provider layer is structured for future integration with authorized
              server-side partner APIs.
            </p>
          </div>
        </div>

        <div className="mt-4 divide-y divide-slate-800/70">
          {FUTURE_API_ADAPTERS.map((adapter) => (
            <div
              key={adapter.id}
              className="flex flex-wrap items-start justify-between gap-4 py-3.5"
            >
              <div className="max-w-2xl">
                <div className="text-sm font-medium text-slate-100">{adapter.label}</div>
                <p className="mt-1 text-xs text-slate-400">{adapter.notes}</p>
              </div>
              <div className="text-right font-mono-tabular text-xs text-slate-300">
                <div>{adapter.endpointPattern}</div>
                <div className="mt-0.5 text-slate-400">{adapter.authLocation}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Supported Currencies & Reference FX Table */}
      <section className="rounded-xl border border-slate-800/80 bg-[#111827] p-6">
        <div className="border-b border-slate-800/80 pb-4">
          <h2 className="text-base font-semibold text-slate-100">
            Supported Currencies & Reference Conversion Rates
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Static reference rates are used strictly when you opt into converted multi-currency views.
            Different currencies are never combined raw.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800/80 text-xs font-medium text-slate-400">
                <th className="py-3 pr-4">Code</th>
                <th className="py-3 px-4">Currency</th>
                <th className="py-3 px-4">Symbol</th>
                <th className="py-3 pl-4 text-right">Reference Rate (per 1 USD)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {CURRENCY_LIST.map((curr) => (
                <tr key={curr.code}>
                  <td className="py-2.5 pr-4 font-mono-tabular font-semibold text-slate-100">
                    {curr.code}
                  </td>
                  <td className="py-2.5 px-4 text-slate-300">{curr.name}</td>
                  <td className="py-2.5 px-4 font-mono-tabular text-slate-300">{curr.symbol}</td>
                  <td className="py-2.5 pl-4 text-right font-mono-tabular text-slate-200">
                    {curr.referencePerUsd.toFixed(curr.decimals === 0 ? 2 : 2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmDialog
        isOpen={Boolean(pendingImport)}
        title="Replace Local Data with JSON Import?"
        message={
          pendingImport
            ? `Importing "${pendingImport.fileName}" (${pendingImport.products.length} product(s), ${pendingImport.activities.length} activity record(s)) will completely replace your current ${products.length} tracked product(s) in local storage. Records are not merged.`
            : ''
        }
        confirmLabel="Replace Existing Data"
        tone="neutral"
        onConfirm={handleConfirmImport}
        onCancel={() => setPendingImport(null)}
      />
    </div>
  );
}
