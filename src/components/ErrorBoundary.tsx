import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: null,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application ErrorBoundary caught an error:', error, info);
  }

  private handleRecover = (): void => {
    this.setState({
      hasError: false,
      errorMessage: null,
    });
  };

  private handleReload = (): void => {
    window.location.reload();
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B0F17] p-6 text-slate-100">
        <div
          role="alert"
          className="w-full max-w-lg rounded-xl border border-rose-500/30 bg-[#111827] p-6 shadow-2xl"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-400">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-lg font-semibold text-slate-50">
                Something went wrong while rendering Meridian Price
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                Your tracked products and price history in browser storage were not deleted. You can
                try recovering the interface or reloading the page.
              </p>
              {this.state.errorMessage && (
                <div className="mt-3 rounded-lg border border-slate-800 bg-[#0B0F17] px-3.5 py-2.5 font-mono-tabular text-xs text-rose-200/90 break-words">
                  {this.state.errorMessage}
                </div>
              )}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={this.handleRecover}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 hover:text-slate-100"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Try Recovering View
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500"
            >
              Reload Page
            </button>
          </div>
        </div>
      </div>
    );
  }
}
