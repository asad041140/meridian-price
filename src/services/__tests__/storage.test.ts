import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  CURRENT_SCHEMA_VERSION,
  classifyStorageError,
  clearAllTrackerState,
  loadTrackerStateWithStatus,
  resetToDemoState,
  saveTrackerState,
  validateTrackerPayload,
  type PersistedTrackerState,
} from '../storage';

function buildValidPayload(): PersistedTrackerState {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    products: [
      {
        id: 'prod-valid-1',
        name: 'Valid Product',
        category: 'Audio',
        productUrl: 'https://example.com/item',
        storeName: 'Example Store',
        currency: 'USD',
        currentPrice: 199.99,
        previousPrice: 229.99,
        targetPrice: 180,
        imageUrl: '/src/assets/images/test.jpg',
        notes: 'Tracked sample',
        isDemoData: false,
        createdAt: '2026-05-01T10:00:00.000Z',
        updatedAt: '2026-05-10T10:00:00.000Z',
        priceHistory: [
          {
            id: 'h-1',
            date: '2026-05-01',
            price: 229.99,
            storeName: 'Example Store',
            currency: 'USD',
          },
          {
            id: 'h-2',
            date: '2026-05-10',
            price: 199.99,
            storeName: 'Example Store',
            currency: 'USD',
          },
        ],
        storeOffers: [
          {
            id: 'o-1',
            storeName: 'Example Store',
            storeUrl: 'https://example.com/item',
            currency: 'USD',
            currentPrice: 199.99,
            lastUpdated: '2026-05-10',
            inStock: true,
          },
        ],
      },
    ],
    activities: [
      {
        id: 'act-1',
        productId: 'prod-valid-1',
        productName: 'Valid Product',
        type: 'price_drop',
        storeName: 'Example Store',
        currency: 'USD',
        price: 199.99,
        previousPrice: 229.99,
        timestamp: '2026-05-10T10:00:00.000Z',
        isDemoData: false,
      },
    ],
  };
}

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  public quotaErrorOnSet = false;
  public securityErrorOnAccess = false;

  get length(): number {
    return this.map.size;
  }

  clear(): void {
    this.map.clear();
  }

  getItem(key: string): string | null {
    if (this.securityErrorOnAccess) {
      const err = new Error('Storage access is denied');
      err.name = 'SecurityError';
      throw err;
    }
    return this.map.get(key) ?? null;
  }

  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  setItem(key: string, value: string): void {
    if (this.securityErrorOnAccess) {
      const err = new Error('Storage access is denied');
      err.name = 'SecurityError';
      throw err;
    }
    if (this.quotaErrorOnSet) {
      const err = new Error('Quota exceeded');
      err.name = 'QuotaExceededError';
      throw err;
    }
    this.map.set(key, value);
  }
}

describe('JSON payload validation & LocalStorage persistence', () => {
  const originalWindow = (globalThis as { window?: unknown }).window;
  let mockStorage: MemoryStorage;

  beforeEach(() => {
    mockStorage = new MemoryStorage();
    (globalThis as { window?: unknown }).window = {
      localStorage: mockStorage,
    };
  });

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  });

  it('validates clean import payloads and rejects missing or unsupported schemaVersion', () => {
    const valid = buildValidPayload();
    const res = validateTrackerPayload(valid, { requireSchemaVersion: true });
    expect(res.valid).toBe(true);

    const missingSchema = { products: valid.products, activities: valid.activities };
    expect(
      validateTrackerPayload(missingSchema, { requireSchemaVersion: true }).valid
    ).toBe(false);
    // Optional for legacy persisted LocalStorage state
    expect(
      validateTrackerPayload(missingSchema, { requireSchemaVersion: false }).valid
    ).toBe(true);

    expect(
      validateTrackerPayload({ ...valid, schemaVersion: 99 }, { requireSchemaVersion: true }).valid
    ).toBe(false);
  });

  it('rejects duplicate product ids, unsafe URLs, unsupported currencies, and invalid prices/dates', () => {
    const base = buildValidPayload();

    const dupIds = { ...base, products: [base.products[0], { ...base.products[0] }] };
    expect(validateTrackerPayload(dupIds, { requireSchemaVersion: true }).valid).toBe(false);

    const badUrl = buildValidPayload();
    badUrl.products[0].productUrl = 'javascript:alert(1)';
    expect(validateTrackerPayload(badUrl, { requireSchemaVersion: true }).valid).toBe(false);

    const badImage = buildValidPayload();
    badImage.products[0].imageUrl = '//evil.com/pic.png';
    expect(validateTrackerPayload(badImage, { requireSchemaVersion: true }).valid).toBe(false);

    const badCurrency = buildValidPayload();
    (badCurrency.products[0] as unknown as { currency: string }).currency = 'JPY';
    expect(validateTrackerPayload(badCurrency, { requireSchemaVersion: true }).valid).toBe(false);

    const nonPositivePrice = buildValidPayload();
    nonPositivePrice.products[0].currentPrice = 0;
    expect(validateTrackerPayload(nonPositivePrice, { requireSchemaVersion: true }).valid).toBe(
      false
    );

    const badHistoryDate = buildValidPayload();
    badHistoryDate.products[0].priceHistory[0].date = '2026-02-30';
    expect(validateTrackerPayload(badHistoryDate, { requireSchemaVersion: true }).valid).toBe(
      false
    );
  });

  it('classifies quota, blocked-storage, and invalid-data errors accurately', () => {
    const quotaErr = new Error('QuotaExceededError');
    quotaErr.name = 'QuotaExceededError';
    expect(classifyStorageError(quotaErr).code).toBe('quota_exceeded');

    const secErr = new Error('Access denied');
    secErr.name = 'SecurityError';
    expect(classifyStorageError(secErr).code).toBe('storage_blocked');

    expect(classifyStorageError(new SyntaxError('Unexpected token')).code).toBe('invalid_data');
  });

  it('handles initial demo seed, round-trip persistence, quota failure, blocked storage, and corrupted data safely', () => {
    // 1. Empty storage initializes demo_initial
    const initialLoad = loadTrackerStateWithStatus();
    expect(initialLoad.source).toBe('demo_initial');
    expect(initialLoad.state.products.length).toBeGreaterThan(0);

    // 2. Saving valid user state loads back as stored
    const customState = buildValidPayload();
    expect(saveTrackerState(customState).ok).toBe(true);
    const reloaded = loadTrackerStateWithStatus();
    expect(reloaded.source).toBe('stored');
    expect(reloaded.state.products[0].id).toBe('prod-valid-1');

    // 3. Quota exceeded on save surfaces error without crashing
    mockStorage.quotaErrorOnSet = true;
    const quotaSave = saveTrackerState(customState);
    expect(quotaSave.ok).toBe(false);
    expect(quotaSave.errorCode).toBe('quota_exceeded');
    mockStorage.quotaErrorOnSet = false;

    // 4. Blocked storage returns demo_fallback with storage_blocked
    mockStorage.securityErrorOnAccess = true;
    const blockedLoad = loadTrackerStateWithStatus();
    expect(blockedLoad.source).toBe('demo_fallback');
    expect(blockedLoad.errorCode).toBe('storage_blocked');
    mockStorage.securityErrorOnAccess = false;

    // 5. Corrupted persisted JSON returns demo_fallback and preserves raw stored value untouched
    mockStorage.setItem('meridian_price_tracker_state_v1', '{broken-json');
    const corruptedLoad = loadTrackerStateWithStatus();
    expect(corruptedLoad.source).toBe('demo_fallback');
    expect(corruptedLoad.errorCode).toBe('invalid_data');
    expect(mockStorage.getItem('meridian_price_tracker_state_v1')).toBe('{broken-json');

    // 6. Clear & Reset helpers work cleanly
    const cleared = clearAllTrackerState();
    expect(cleared.saveResult.ok).toBe(true);
    expect(cleared.state.products).toEqual([]);

    const reset = resetToDemoState();
    expect(reset.saveResult.ok).toBe(true);
    expect(reset.state.products.length).toBeGreaterThan(0);
  });
});
