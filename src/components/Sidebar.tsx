import { useRef } from 'react';
import {
  BarChart3,
  Database,
  LayoutDashboard,
  Package,
  Target,
  X,
} from 'lucide-react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import type { AppView } from '../types/priceTracker';

interface SidebarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  productCount: number;
  targetsReachedCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: {
  id: Exclude<AppView, 'product-detail'>;
  label: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'comparisons', label: 'Store Compare', icon: BarChart3 },
  { id: 'targets', label: 'Target Prices', icon: Target },
  { id: 'data-api', label: 'Data & API', icon: Database },
];

export function Sidebar({
  activeView,
  onNavigate,
  productCount,
  targetsReachedCount,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const effectiveActive = activeView === 'product-detail' ? 'products' : activeView;
  const mobileDrawerRef = useRef<HTMLElement>(null);

  useDialogFocus({
    isOpen: mobileOpen,
    containerRef: mobileDrawerRef,
    onClose: onCloseMobile,
  });

  const navContent = (
    <div className="flex h-full flex-col bg-[#0E131D] border-r border-slate-800/80">
      <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-5">
        <button
          type="button"
          onClick={() => {
            onNavigate('dashboard');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <svg
            viewBox="0 0 28 28"
            className="h-7 w-7 shrink-0"
            fill="none"
            aria-hidden="true"
          >
            <rect width="28" height="28" rx="6" fill="#1D4ED8" />
            <path
              d="M6.5 18.5L11.5 13L15.5 16L21.5 9.5"
              stroke="#FFFFFF"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="21.5" cy="9.5" r="2" fill="#10B981" />
          </svg>
          <span className="font-display text-base font-bold tracking-tight text-slate-100 whitespace-nowrap">
            Meridian Price
          </span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-100 lg:hidden"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Primary navigation" className="flex-1 space-y-1 px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = effectiveActive === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                onCloseMobile();
              }}
              className={`flex w-full min-h-[44px] sm:min-h-[42px] items-center justify-between rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-blue-600/15 text-blue-400'
                  : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.id === 'products' && (
                <span className="font-mono-tabular text-xs text-slate-400">{productCount}</span>
              )}
              {item.id === 'targets' && targetsReachedCount > 0 && (
                <span className="font-mono-tabular text-xs font-medium text-emerald-400">
                  {targetsReachedCount} hit
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-800/80 px-5 py-4 text-xs text-slate-400">
        <div className="font-medium text-slate-300">Manual Tracking Mode</div>
        <p className="mt-1 leading-relaxed text-slate-400">
          Prices persist locally in your browser. Sample records are marked DEMO DATA.
        </p>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-64 shrink-0 lg:block">{navContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            ref={mobileDrawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            tabIndex={-1}
            className="relative z-10 w-64 max-w-[82vw] focus:outline-none"
          >
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
