import type { CurrencyCode, TrackedProduct } from '../types/priceTracker';

export interface ProviderQuote {
  storeName: string;
  currency: CurrencyCode;
  price: number;
  observedAt: string;
  sourceType: 'manual' | 'authorized_api';
}

export interface PriceDataProvider {
  readonly id: string;
  readonly name: string;
  readonly mode: 'manual' | 'authorized_api';
  readonly description: string;
  validateProductUrl(rawUrl: string): { valid: boolean; normalizedUrl?: string; error?: string };
  /**
   * Future integration hook for authorized partner APIs via a secure backend proxy (/api/prices/*).
   * Arbitrary client-side website scraping is intentionally unsupported.
   */
  fetchLatestQuote?(productUrl: string): Promise<ProviderQuote | null>;
}

const UNSAFE_SCHEME_PATTERN = /^\s*(javascript|data|vbscript|file|blob):/i;

export function validateHttpUrl(
  rawUrl: string,
  label = 'URL'
): { valid: boolean; normalizedUrl?: string; error?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: `${label} is required.` };
  }
  if (trimmed.startsWith('//') || UNSAFE_SCHEME_PATTERN.test(trimmed)) {
    return { valid: false, error: `${label} must start with http:// or https://` };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, error: `${label} must start with http:// or https://` };
    }
    return { valid: true, normalizedUrl: parsed.toString() };
  } catch {
    return {
      valid: false,
      error: `Please enter a valid ${label} (e.g., https://store.com/item).`,
    };
  }
}

export function normalizeProductUrlForComparison(rawUrl: string): string | null {
  const check = validateHttpUrl(rawUrl, 'Product URL');
  if (!check.valid || !check.normalizedUrl) {
    return null;
  }
  try {
    const parsed = new URL(check.normalizedUrl);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const port = parsed.port ? `:${parsed.port}` : '';
    const trimmedPath = parsed.pathname.replace(/\/+$/, '');
    const pathname = trimmedPath || '/';
    const sortedParams = Array.from(parsed.searchParams.entries()).sort((a, b) => {
      const keyDiff = a[0].localeCompare(b[0]);
      return keyDiff !== 0 ? keyDiff : a[1].localeCompare(b[1]);
    });
    const search = new URLSearchParams(sortedParams).toString();
    return `${host}${port}${pathname}${search ? `?${search}` : ''}`;
  } catch {
    return null;
  }
}

export function findDuplicateProductsByUrl(
  products: readonly TrackedProduct[],
  rawUrl: string,
  excludeProductId?: string
): TrackedProduct[] {
  const normalizedTarget = normalizeProductUrlForComparison(rawUrl);
  if (!normalizedTarget) {
    return [];
  }
  return products.filter((product) => {
    if (excludeProductId && product.id === excludeProductId) {
      return false;
    }
    const normalizedExisting = normalizeProductUrlForComparison(product.productUrl);
    return normalizedExisting !== null && normalizedExisting === normalizedTarget;
  });
}

export function validateImageUrl(
  rawUrl: string
): { valid: boolean; normalizedUrl?: string; error?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: true, normalizedUrl: undefined };
  }
  if (UNSAFE_SCHEME_PATTERN.test(trimmed) || trimmed.startsWith('//')) {
    return {
      valid: false,
      error: 'Image URL cannot use unsafe schemes or protocol-relative paths.',
    };
  }
  // Allow clean root-relative local asset paths (e.g., /src/assets/...) but not //host/...
  if (trimmed.startsWith('/')) {
    if (/[\s"'<>]/.test(trimmed) || trimmed.includes('..')) {
      return {
        valid: false,
        error: 'Local image path contains invalid characters.',
      };
    }
    return { valid: true, normalizedUrl: trimmed };
  }

  const httpCheck = validateHttpUrl(trimmed, 'Image URL');
  if (!httpCheck.valid) {
    return {
      valid: false,
      error: 'Image URL must use http://, https://, or be left blank.',
    };
  }
  return { valid: true, normalizedUrl: httpCheck.normalizedUrl };
}

export function getSafeExternalUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null;
  const check = validateHttpUrl(rawUrl);
  return check.valid && check.normalizedUrl ? check.normalizedUrl : null;
}

export function getSafeImageUrl(rawUrl: string | undefined): string | undefined {
  if (!rawUrl) return undefined;
  const check = validateImageUrl(rawUrl);
  return check.valid ? check.normalizedUrl : undefined;
}

export const ManualEntryProvider: PriceDataProvider = {
  id: 'manual-entry',
  name: 'Manual Price Entry & Local Storage',
  mode: 'manual',
  description:
    'User-recorded prices and store offers persisted locally. Does not scrape external websites or fabricate live prices.',
  validateProductUrl(rawUrl: string) {
    return validateHttpUrl(rawUrl, 'Product URL');
  },
};

export interface AuthorizedApiAdapterSpec {
  id: string;
  label: string;
  endpointPattern: string;
  authLocation: 'server-side proxy only';
  status: 'ready_for_integration';
  notes: string;
}

export const FUTURE_API_ADAPTERS: AuthorizedApiAdapterSpec[] = [
  {
    id: 'retailer-partner-api',
    label: 'Authorized Retailer Partner API',
    endpointPattern: '/api/providers/retailer/quote',
    authLocation: 'server-side proxy only',
    status: 'ready_for_integration',
    notes:
      'Connects through an authenticated backend route so API keys and OAuth tokens never enter frontend bundles.',
  },
  {
    id: 'fx-reference-api',
    label: 'Central Bank / Licensed FX Feed',
    endpointPattern: '/api/providers/fx/rates',
    authLocation: 'server-side proxy only',
    status: 'ready_for_integration',
    notes:
      'Replaces static reference conversion rates with scheduled daily FX rates fetched server-side.',
  },
];
