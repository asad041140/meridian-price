import { describe, expect, it } from 'vitest';
import {
  CURRENCY_LIST,
  SUPPORTED_CURRENCIES,
  convertWithReferenceRate,
  formatPrice,
  getReferenceRateLabel,
  resolveCurrencyConfig,
} from '../currency';

describe('currency service', () => {
  it('resolves all supported currencies and flags missing/unsupported codes safely', () => {
    for (const config of CURRENCY_LIST) {
      const resolved = resolveCurrencyConfig(config.code);
      expect(resolved.isFallback).toBe(false);
      expect(resolved.config.code).toBe(config.code);
      expect(resolved.rawCode).toBe(config.code);
    }

    const unsupported = resolveCurrencyConfig('JPY');
    expect(unsupported.isFallback).toBe(true);
    expect(unsupported.config.code).toBe('USD');
    expect(unsupported.rawCode).toBe('JPY');

    const missing = resolveCurrencyConfig(undefined);
    expect(missing.isFallback).toBe(true);
    expect(missing.config.code).toBe('USD');
    expect(missing.rawCode).toBe('USD');

    const nullCurrency = resolveCurrencyConfig(null);
    expect(nullCurrency.isFallback).toBe(true);
    expect(nullCurrency.rawCode).toBe('USD');
  });

  it('formats supported currencies cleanly including zero-decimal and compact modes', () => {
    const usd = formatPrice(328, 'USD');
    expect(usd).toContain('328.00');
    expect(usd).toContain('$');

    const usdWithCode = formatPrice(328, 'USD', { includeCode: true });
    expect(usdWithCode.startsWith('USD ')).toBe(true);

    const pkr = formatPrice(54500, 'PKR');
    expect(pkr).toContain('54,500');
    expect(pkr).not.toContain('.00');

    const compactUsd = formatPrice(12500, 'USD', { compact: true });
    expect(compactUsd).toMatch(/12\.5K/i);
  });

  it('never throws on missing/unsupported currencies or non-finite prices', () => {
    expect(formatPrice(199.5, 'JPY')).toBe('JPY 199.50');
    expect(formatPrice(42, undefined)).toBe('USD 42.00');
    expect(formatPrice(Number.NaN, 'USD')).toContain('0.00');
    expect(formatPrice(Number.POSITIVE_INFINITY, 'EUR')).toContain('0,00');
  });

  it('converts between supported currencies using reference rates and respects target decimals', () => {
    expect(convertWithReferenceRate(250, 'USD', 'USD')).toBe(250);

    // 1 USD = 278.5 PKR -> 557 PKR should be ~2.00 USD
    expect(convertWithReferenceRate(557, 'PKR', 'USD')).toBe(2);

    // 100 USD -> PKR rounds to 0 decimals (27850)
    expect(convertWithReferenceRate(100, 'USD', 'PKR')).toBe(27850);

    // Cross-currency conversion via USD
    const eurToGbp = convertWithReferenceRate(
      100,
      'EUR',
      'GBP'
    );
    const expected =
      Math.round(
        ((100 / SUPPORTED_CURRENCIES.EUR.referencePerUsd) *
          SUPPORTED_CURRENCIES.GBP.referencePerUsd) *
          100
      ) / 100;
    expect(eurToGbp).toBe(expected);
  });

  it('returns readable reference rate labels for matching, distinct, and unsupported currencies', () => {
    expect(getReferenceRateLabel('EUR', 'EUR')).toBe('1 EUR = 1 EUR');
    expect(getReferenceRateLabel('USD', 'PKR')).toContain('1 USD ≈');
    expect(getReferenceRateLabel('USD', 'PKR')).toContain('PKR (Ref. FX)');
    expect(getReferenceRateLabel('USD', 'EUR')).toContain('EUR (Ref. FX)');
  });
});
