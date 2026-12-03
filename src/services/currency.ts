import type { CurrencyCode, CurrencyConfig } from '../types/priceTracker';

export const SUPPORTED_CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  USD: {
    code: 'USD',
    symbol: '$',
    name: 'US Dollar',
    locale: 'en-US',
    decimals: 2,
    referencePerUsd: 1.0,
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    name: 'Euro',
    locale: 'de-DE',
    decimals: 2,
    referencePerUsd: 0.92,
  },
  GBP: {
    code: 'GBP',
    symbol: '£',
    name: 'British Pound',
    locale: 'en-GB',
    decimals: 2,
    referencePerUsd: 0.79,
  },
  PKR: {
    code: 'PKR',
    symbol: 'Rs',
    name: 'Pakistani Rupee',
    locale: 'en-PK',
    decimals: 0,
    referencePerUsd: 278.5,
  },
  INR: {
    code: 'INR',
    symbol: '₹',
    name: 'Indian Rupee',
    locale: 'en-IN',
    decimals: 0,
    referencePerUsd: 84.4,
  },
  CAD: {
    code: 'CAD',
    symbol: 'CA$',
    name: 'Canadian Dollar',
    locale: 'en-CA',
    decimals: 2,
    referencePerUsd: 1.4,
  },
  AUD: {
    code: 'AUD',
    symbol: 'A$',
    name: 'Australian Dollar',
    locale: 'en-AU',
    decimals: 2,
    referencePerUsd: 1.54,
  },
};

export const CURRENCY_LIST: CurrencyConfig[] = Object.values(SUPPORTED_CURRENCIES);

const FALLBACK_CURRENCY_CONFIG: CurrencyConfig = SUPPORTED_CURRENCIES.USD;

/**
 * Resolves a currency configuration safely.
 * If a missing or unsupported currency code is supplied at runtime,
 * falls back to USD formatting config while preserving a fallback flag
 * so formatting never throws an uncaught TypeError.
 */
export function resolveCurrencyConfig(
  currency: CurrencyCode | string | null | undefined
): { config: CurrencyConfig; isFallback: boolean; rawCode: string } {
  if (
    typeof currency === 'string' &&
    Object.prototype.hasOwnProperty.call(SUPPORTED_CURRENCIES, currency)
  ) {
    return {
      config: SUPPORTED_CURRENCIES[currency as CurrencyCode],
      isFallback: false,
      rawCode: currency,
    };
  }
  return {
    config: FALLBACK_CURRENCY_CONFIG,
    isFallback: true,
    rawCode: typeof currency === 'string' && currency.trim() ? currency.trim() : FALLBACK_CURRENCY_CONFIG.code,
  };
}

export function formatPrice(
  amount: number,
  currency: CurrencyCode | string | null | undefined,
  options?: { includeCode?: boolean; compact?: boolean }
): string {
  const { config, isFallback, rawCode } = resolveCurrencyConfig(currency);
  const safeAmount = Number.isFinite(amount) ? amount : 0;

  if (isFallback) {
    // Documented fallback for unsupported/missing currency codes: avoid mislabeling with '$'
    // by formatting the numeric value with USD decimal rules and the explicit code label.
    const formattedPlain = safeAmount.toLocaleString(FALLBACK_CURRENCY_CONFIG.locale, {
      minimumFractionDigits: FALLBACK_CURRENCY_CONFIG.decimals,
      maximumFractionDigits: FALLBACK_CURRENCY_CONFIG.decimals,
    });
    return `${rawCode} ${formattedPlain}`;
  }

  try {
    if (options?.compact && Math.abs(safeAmount) >= 1000) {
      const formattedCompact = new Intl.NumberFormat(config.locale, {
        style: 'currency',
        currency: config.code,
        notation: 'compact',
        maximumFractionDigits: 1,
      }).format(safeAmount);
      return options.includeCode ? `${config.code} ${formattedCompact}` : formattedCompact;
    }

    const formatted = new Intl.NumberFormat(config.locale, {
      style: 'currency',
      currency: config.code,
      minimumFractionDigits: config.decimals,
      maximumFractionDigits: config.decimals,
    }).format(safeAmount);

    return options?.includeCode ? `${config.code} ${formatted}` : formatted;
  } catch {
    const fixed = safeAmount.toFixed(config.decimals);
    return options?.includeCode ? `${config.code} ${fixed}` : `${config.symbol}${fixed}`;
  }
}

/**
 * Converts an amount from one supported currency to another using static reference FX rates.
 * Always display a clear notice when reference conversion is used.
 * Falls back to returning the original finite amount if either currency code is unsupported.
 */
export function convertWithReferenceRate(
  amount: number,
  fromCurrency: CurrencyCode,
  toCurrency: CurrencyCode
): number {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  if (fromCurrency === toCurrency) {
    return safeAmount;
  }
  const fromResolved = resolveCurrencyConfig(fromCurrency);
  const toResolved = resolveCurrencyConfig(toCurrency);
  if (fromResolved.isFallback || toResolved.isFallback) {
    return safeAmount;
  }
  const fromRate = fromResolved.config.referencePerUsd;
  const toRate = toResolved.config.referencePerUsd;
  const inUsd = safeAmount / fromRate;
  const converted = inUsd * toRate;
  const targetDecimals = toResolved.config.decimals;
  const factor = Math.pow(10, targetDecimals);
  return Math.round(converted * factor) / factor;
}

export function getReferenceRateLabel(
  fromCurrency: CurrencyCode,
  toCurrency: CurrencyCode
): string {
  if (fromCurrency === toCurrency) {
    return `1 ${fromCurrency} = 1 ${toCurrency}`;
  }
  const fromResolved = resolveCurrencyConfig(fromCurrency);
  const toResolved = resolveCurrencyConfig(toCurrency);
  if (fromResolved.isFallback || toResolved.isFallback) {
    return `Reference FX unavailable (${fromResolved.rawCode} → ${toResolved.rawCode})`;
  }
  const rate = convertWithReferenceRate(1, fromCurrency, toCurrency);
  const decimals = toResolved.config.decimals === 0 ? 2 : 4;
  return `1 ${fromCurrency} ≈ ${rate.toFixed(decimals)} ${toCurrency} (Ref. FX)`;
}
