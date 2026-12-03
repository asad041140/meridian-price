import { describe, expect, it } from 'vitest';
import { createDemoActivities, createDemoProducts } from '../../data/demoData';
import type { PriceRecord, StoreOffer, TrackedProduct } from '../../types/priceTracker';
import { convertWithReferenceRate } from '../currency';
import {
  applyManualPriceLog,
  comparePriceRecordsAsc,
  comparePriceRecordsDesc,
  computeHistoryStats,
  computeSafePortfolioAverage,
  filterHistoryByRange,
  filterProductsBySearchAndCriteria,
  formatLocalDate,
  getNormalizedStoreOffers,
  getProductPriceDelta,
  getTargetStatus,
  hasMultipleCurrencies,
  parseLocalDate,
  removeStoreOffer,
  resolveProductAfterHistoryDelete,
  sortProducts,
  synchronizeStoreOffersAfterHistoryDelete,
  upsertStoreOffer,
} from '../priceAnalytics';

function makeProduct(overrides: Partial<TrackedProduct> = {}): TrackedProduct {
  return {
    id: 'prod-1',
    name: 'Test Headphones',
    category: 'Audio',
    productUrl: 'https://example.com/headphones',
    storeName: 'Example Store',
    currency: 'USD',
    currentPrice: 300,
    previousPrice: 350,
    targetPrice: 280,
    notes: 'Wireless noise cancelling',
    isDemoData: false,
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-05-01T10:00:00.000Z',
    priceHistory: [
      {
        id: 'h-1',
        date: '2026-04-01',
        price: 350,
        storeName: 'Example Store',
        currency: 'USD',
      },
      {
        id: 'h-2',
        date: '2026-05-01',
        price: 300,
        storeName: 'Example Store',
        currency: 'USD',
      },
    ],
    storeOffers: [
      {
        id: 'o-1',
        storeName: 'Example Store',
        storeUrl: 'https://example.com/headphones',
        currency: 'USD',
        currentPrice: 300,
        lastUpdated: '2026-05-01',
        inStock: true,
        isDemoData: false,
      },
    ],
    ...overrides,
  };
}

describe('date parsing & price history analytics', () => {
  it('formats and validates local calendar dates strictly', () => {
    const sample = new Date(2026, 4, 9, 23, 59, 59);
    expect(formatLocalDate(sample)).toBe('2026-05-09');

    const parsed = parseLocalDate('2026-05-09');
    expect(parsed).not.toBeNull();
    expect(parsed?.getFullYear()).toBe(2026);
    expect(parsed?.getMonth()).toBe(4);
    expect(parsed?.getDate()).toBe(9);

    // Reject overflow / invalid calendar dates
    expect(parseLocalDate('2026-02-30')).toBeNull();
    expect(parseLocalDate('2026-13-01')).toBeNull();
    expect(parseLocalDate('05-09-2026')).toBeNull();
  });

  it('includes exact boundary dates for 7d/30d/90d/1y filters even late in the day', () => {
    const referenceNow = new Date(2026, 4, 15, 23, 59, 59, 999);
    const history: PriceRecord[] = [
      { id: 'r-400', date: '2025-04-01', price: 400, storeName: 'S', currency: 'USD' },
      { id: 'r-1y-exact', date: '2025-05-15', price: 390, storeName: 'S', currency: 'USD' },
      { id: 'r-90-out', date: '2026-02-13', price: 380, storeName: 'S', currency: 'USD' },
      { id: 'r-90-exact', date: '2026-02-14', price: 370, storeName: 'S', currency: 'USD' },
      { id: 'r-30-exact', date: '2026-04-15', price: 340, storeName: 'S', currency: 'USD' },
      { id: 'r-7-out', date: '2026-05-07', price: 320, storeName: 'S', currency: 'USD' },
      { id: 'r-7-exact', date: '2026-05-08', price: 310, storeName: 'S', currency: 'USD' },
      { id: 'r-today', date: '2026-05-15', price: 295, storeName: 'S', currency: 'USD' },
    ];

    expect(filterHistoryByRange(history, '7d', undefined, referenceNow).map((r) => r.id)).toEqual([
      'r-7-exact',
      'r-today',
    ]);
    expect(filterHistoryByRange(history, '30d', undefined, referenceNow).map((r) => r.id)).toEqual([
      'r-30-exact',
      'r-7-out',
      'r-7-exact',
      'r-today',
    ]);
    expect(filterHistoryByRange(history, '90d', undefined, referenceNow).map((r) => r.id)).toEqual([
      'r-90-exact',
      'r-30-exact',
      'r-7-out',
      'r-7-exact',
      'r-today',
    ]);
    expect(filterHistoryByRange(history, '1y', undefined, referenceNow).map((r) => r.id)).toEqual([
      'r-1y-exact',
      'r-90-out',
      'r-90-exact',
      'r-30-exact',
      'r-7-out',
      'r-7-exact',
      'r-today',
    ]);
    expect(filterHistoryByRange(history, 'all', undefined, referenceNow)).toHaveLength(
      history.length
    );
  });

  it('orders same-date records deterministically using sequence and recordedAt', () => {
    const legacy: PriceRecord = {
      id: 'h-legacy',
      date: '2026-05-15',
      price: 340,
      storeName: 'Store',
      currency: 'USD',
    };
    const firstLogged: PriceRecord = {
      id: 'h-a',
      date: '2026-05-15',
      price: 330,
      storeName: 'Store',
      currency: 'USD',
      recordedAt: '2026-05-15T10:00:00.000Z',
      sequence: 1,
    };
    const secondLogged: PriceRecord = {
      id: 'h-b',
      date: '2026-05-15',
      price: 315,
      storeName: 'Store',
      currency: 'USD',
      recordedAt: '2026-05-15T10:00:00.000Z',
      sequence: 2,
    };

    const asc = [secondLogged, legacy, firstLogged].sort(comparePriceRecordsAsc);
    expect(asc.map((r) => r.id)).toEqual(['h-legacy', 'h-a', 'h-b']);

    const desc = [legacy, firstLogged, secondLogged].sort(comparePriceRecordsDesc);
    expect(desc.map((r) => r.id)).toEqual(['h-b', 'h-a', 'h-legacy']);
  });

  it('computes min, max, avg, latest, and change percentage from history', () => {
    const history: PriceRecord[] = [
      { id: '1', date: '2026-05-01', price: 400, storeName: 'S', currency: 'USD' },
      { id: '2', date: '2026-05-05', price: 320, storeName: 'S', currency: 'USD' },
      { id: '3', date: '2026-05-10', price: 360, storeName: 'S', currency: 'USD' },
    ];
    const stats = computeHistoryStats(history, 'USD');
    expect(stats).not.toBeNull();
    expect(stats?.min).toBe(320);
    expect(stats?.max).toBe(400);
    expect(stats?.avg).toBeCloseTo(360, 4);
    expect(stats?.latest).toBe(360);
    expect(stats?.changeAmount).toBe(-40);
    expect(stats?.changePercent).toBeCloseTo(-10, 4);
    expect(computeHistoryStats([], 'USD')).toBeNull();
  });

  it('computes demo dataset products and activities with valid structure', () => {
    const products = createDemoProducts();
    const activities = createDemoActivities();
    expect(products.length).toBeGreaterThanOrEqual(5);
    expect(activities.length).toBeGreaterThanOrEqual(4);
    for (const product of products) {
      expect(product.currentPrice).toBeGreaterThan(0);
      expect(product.priceHistory.length).toBeGreaterThan(0);
      expect(product.storeOffers.length).toBeGreaterThan(0);
    }
  });
});

describe('target price & price delta calculations', () => {
  it('handles unset, above-target, exact-match, and below-target states accurately', () => {
    expect(getTargetStatus(makeProduct({ targetPrice: null }))).toEqual({
      hasTarget: false,
      targetPrice: null,
      difference: 0,
      percentAway: 0,
      reached: false,
    });

    const above = getTargetStatus(makeProduct({ currentPrice: 330, targetPrice: 300 }));
    expect(above.hasTarget).toBe(true);
    expect(above.reached).toBe(false);
    expect(above.difference).toBe(30);
    expect(above.percentAway).toBeCloseTo(10, 4);

    const exact = getTargetStatus(makeProduct({ currentPrice: 300, targetPrice: 300 }));
    expect(exact.reached).toBe(true);
    expect(exact.difference).toBe(0);

    const below = getTargetStatus(makeProduct({ currentPrice: 270, targetPrice: 300 }));
    expect(below.reached).toBe(true);
    expect(below.difference).toBe(-30);
  });

  it('calculates product price delta direction cleanly', () => {
    expect(getProductPriceDelta(makeProduct({ currentPrice: 300, previousPrice: 350 })).direction).toBe('down');
    expect(getProductPriceDelta(makeProduct({ currentPrice: 360, previousPrice: 350 })).direction).toBe('up');
    expect(getProductPriceDelta(makeProduct({ currentPrice: 350, previousPrice: 350 })).direction).toBe('flat');
    expect(getProductPriceDelta(makeProduct({ currentPrice: 350, previousPrice: null })).direction).toBe('flat');
  });
});

describe('currency-safe comparisons, portfolio average, search & sorting', () => {
  it('identifies cheapest store offer in native currency and flags mixed-currency offers', () => {
    const sameCurrency = makeProduct({
      currency: 'USD',
      storeOffers: [
        { id: 'a', storeName: 'Store A', currency: 'USD', currentPrice: 349, lastUpdated: '2026-05-01', inStock: true },
        { id: 'b', storeName: 'Store B', currency: 'USD', currentPrice: 319, lastUpdated: '2026-05-01', inStock: true },
      ],
    });
    const resSame = getNormalizedStoreOffers(sameCurrency, 'USD');
    expect(resSame.hasMixedCurrencies).toBe(false);
    expect(resSame.cheapestOffer?.id).toBe('b');

    const mixedCurrency = makeProduct({
      currency: 'USD',
      storeOffers: [
        { id: 'us', storeName: 'US Store', currency: 'USD', currentPrice: 300, lastUpdated: '2026-05-01', inStock: true },
        { id: 'uk', storeName: 'UK Store', currency: 'GBP', currentPrice: 220, lastUpdated: '2026-05-01', inStock: true },
      ],
    });
    const resMixed = getNormalizedStoreOffers(mixedCurrency, 'USD');
    expect(resMixed.hasMixedCurrencies).toBe(true);
    // 220 GBP / 0.79 ≈ 278.48 USD < 300 USD
    expect(resMixed.cheapestOffer?.id).toBe('uk');
    expect(resMixed.cheapestOffer?.requiresConversion).toBe(true);
  });

  it('never mixes raw prices across currencies in portfolio average', () => {
    const usd = makeProduct({ id: 'p-usd', currency: 'USD', currentPrice: 100 });
    const pkr = makeProduct({ id: 'p-pkr', currency: 'PKR', currentPrice: 27850 }); // ~100 USD

    const nativeUsd = computeSafePortfolioAverage([usd, pkr], { type: 'native', currency: 'USD' });
    expect(nativeUsd.count).toBe(1);
    expect(nativeUsd.average).toBe(100);
    expect(nativeUsd.isConverted).toBe(false);

    const convertedUsd = computeSafePortfolioAverage([usd, pkr], { type: 'converted', currency: 'USD' });
    expect(convertedUsd.count).toBe(2);
    expect(convertedUsd.average).toBeCloseTo(100, 1);
    expect(convertedUsd.isConverted).toBe(true);
  });

  it('searches product notes and secondary store offers in addition to primary metadata', () => {
    const p1 = makeProduct({
      id: 'p1',
      name: 'Mechanical Keyboard',
      storeName: 'Primary Shop',
      notes: 'QMK VIA hot-swap switches',
      storeOffers: [
        { id: 'o1', storeName: 'Primary Shop', currency: 'USD', currentPrice: 150, lastUpdated: '2026-05-01', inStock: true },
        { id: 'o2', storeName: 'Daraz Mall', currency: 'USD', currentPrice: 145, lastUpdated: '2026-05-01', inStock: true },
      ],
    });
    const p2 = makeProduct({
      id: 'p2',
      name: 'Desk Lamp',
      storeName: 'Lighting Co',
      notes: 'Warm LED bar',
      storeOffers: [],
    });

    const byNote = filterProductsBySearchAndCriteria([p1, p2], {
      searchQuery: 'hot-swap',
      currencyFilter: 'ALL',
      categoryFilter: 'ALL',
      trendFilter: 'all',
    });
    expect(byNote.map((p) => p.id)).toEqual(['p1']);

    const byOfferStore = filterProductsBySearchAndCriteria([p1, p2], {
      searchQuery: 'daraz',
      currencyFilter: 'ALL',
      categoryFilter: 'ALL',
      trendFilter: 'all',
    });
    expect(byOfferStore.map((p) => p.id)).toEqual(['p1']);
  });

  it('sorts single-currency natively and mixed-currency via USD reference conversion', () => {
    const usdLow = makeProduct({ id: 'usd-low', name: 'A', currency: 'USD', currentPrice: 150 });
    const usdHigh = makeProduct({ id: 'usd-high', name: 'B', currency: 'USD', currentPrice: 400 });
    const singleSorted = sortProducts([usdHigh, usdLow], 'price_asc');
    expect(singleSorted.usedReferenceConversion).toBe(false);
    expect(singleSorted.items.map((p) => p.id)).toEqual(['usd-low', 'usd-high']);

    // 54,500 PKR ≈ $195.69 USD; 1,349 GBP ≈ $1,707.59 USD; 328 USD = $328 USD
    const pkrKeyboard = makeProduct({ id: 'pkr', name: 'Keyboard', currency: 'PKR', currentPrice: 54500 });
    const gbpLaptop = makeProduct({ id: 'gbp', name: 'Laptop', currency: 'GBP', currentPrice: 1349 });
    const usdHeadphones = makeProduct({ id: 'usd', name: 'Headphones', currency: 'USD', currentPrice: 328 });

    expect(hasMultipleCurrencies([pkrKeyboard, gbpLaptop, usdHeadphones])).toBe(true);

    const mixedAsc = sortProducts([gbpLaptop, pkrKeyboard, usdHeadphones], 'price_asc', 'USD');
    expect(mixedAsc.usedReferenceConversion).toBe(true);
    expect(mixedAsc.items.map((p) => p.id)).toEqual(['pkr', 'usd', 'gbp']);

    const mixedDesc = sortProducts([pkrKeyboard, usdHeadphones, gbpLaptop], 'price_desc', 'USD');
    expect(mixedDesc.usedReferenceConversion).toBe(true);
    expect(mixedDesc.items.map((p) => p.id)).toEqual(['gbp', 'usd', 'pkr']);
  });
});

describe('store offer synchronization & CRUD', () => {
  it('reverts or removes only the matching store offer when history is deleted', () => {
    const offers: StoreOffer[] = [
      { id: 'o-store-a', storeName: 'Store A', currency: 'USD', currentPrice: 280, lastUpdated: '2026-05-10', inStock: true },
      { id: 'o-store-b', storeName: 'Store B', currency: 'USD', currentPrice: 310, lastUpdated: '2026-05-05', inStock: true },
    ];
    const deleted: PriceRecord = {
      id: 'h-a2',
      date: '2026-05-10',
      price: 280,
      storeName: 'Store A',
      currency: 'USD',
    };
    const remainingAsc: PriceRecord[] = [
      { id: 'h-a1', date: '2026-05-02', price: 320, storeName: 'Store A', currency: 'USD' },
    ];
    const product = makeProduct({ storeOffers: offers });

    const updated = synchronizeStoreOffersAfterHistoryDelete(product, deleted, remainingAsc);
    expect(updated.find((o) => o.id === 'o-store-a')?.currentPrice).toBe(320);
    expect(updated.find((o) => o.id === 'o-store-a')?.lastUpdated).toBe('2026-05-02');
    expect(updated.find((o) => o.id === 'o-store-b')?.currentPrice).toBe(310);

    // Deleting the sole record that created Store A's offer removes Store A's offer while keeping Store B
    const afterEmpty = synchronizeStoreOffersAfterHistoryDelete(
      makeProduct({ storeOffers: offers }),
      deleted,
      []
    );
    expect(afterEmpty.map((o) => o.id)).toEqual(['o-store-b']);
  });

  it('upserts, edits by id, and deletes individual store offers without altering unrelated offers', () => {
    const initial: StoreOffer[] = [
      { id: 'o-1', storeName: 'Amazon US', currency: 'USD', currentPrice: 329, lastUpdated: '2026-05-01', inStock: true },
      { id: 'o-2', storeName: 'Best Buy', currency: 'USD', currentPrice: 349, lastUpdated: '2026-05-01', inStock: true },
    ];

    const edited = upsertStoreOffer(initial, {
      id: 'ignored',
      offerId: 'o-2',
      storeName: 'Best Buy Online',
      storeUrl: 'https://www.bestbuy.com/item',
      currency: 'USD',
      currentPrice: 339,
      inStock: false,
      lastUpdated: '2026-05-15',
    });

    expect(edited).toHaveLength(2);
    expect(edited[0]).toEqual(initial[0]);
    expect(edited[1]).toMatchObject({
      id: 'o-2',
      storeName: 'Best Buy Online',
      storeUrl: 'https://www.bestbuy.com/item',
      currentPrice: 339,
      inStock: false,
      lastUpdated: '2026-05-15',
    });

    const removed = removeStoreOffer(edited, 'o-2');
    expect(removed.map((o) => o.id)).toEqual(['o-1']);
  });
});

describe('mixed-currency history deletion & backdated price logging', () => {
  it('converts remaining cross-currency history records into product.currency on delete', () => {
    const product = makeProduct({
      currency: 'USD',
      currentPrice: 310,
      previousPrice: 298.91,
      priceHistory: [
        {
          id: 'h-gbp-prior',
          date: '2026-04-01',
          price: 200,
          storeName: 'UK Store',
          currency: 'GBP',
        },
        {
          id: 'h-eur-latest',
          date: '2026-04-15',
          price: 276,
          storeName: 'DE Store',
          currency: 'EUR',
        },
        {
          id: 'h-usd-deleted',
          date: '2026-05-01',
          price: 310,
          storeName: 'Example Store',
          currency: 'USD',
        },
      ],
    });

    const resolved = resolveProductAfterHistoryDelete(
      product,
      'h-usd-deleted',
      '2026-05-02T12:00:00.000Z'
    );

    expect(resolved).not.toBeNull();
    expect(resolved?.priceHistory.map((h) => h.id)).toEqual([
      'h-gbp-prior',
      'h-eur-latest',
    ]);
    // Must convert 276 EUR -> USD (300.00) and 200 GBP -> USD (~253.16), never assign raw 276/200
    expect(resolved?.currentPrice).toBe(convertWithReferenceRate(276, 'EUR', 'USD'));
    expect(resolved?.previousPrice).toBe(convertWithReferenceRate(200, 'GBP', 'USD'));
    expect(resolved?.currentPrice).not.toBe(276);

    // Deleting when only 1 record remains is blocked
    const single = makeProduct({
      priceHistory: [
        { id: 'only', date: '2026-05-01', price: 300, storeName: 'S', currency: 'USD' },
      ],
    });
    expect(resolveProductAfterHistoryDelete(single, 'only')).toBeNull();
  });

  it('handles latest chronological manual price updates, store offers, and activities accurately', () => {
    const product = makeProduct({
      currentPrice: 350,
      previousPrice: 380,
      targetPrice: 310,
      priceHistory: [
        { id: 'h-1', date: '2026-04-10', price: 380, storeName: 'Example Store', currency: 'USD', sequence: 1 },
        { id: 'h-2', date: '2026-05-01', price: 350, storeName: 'Example Store', currency: 'USD', sequence: 2 },
      ],
      storeOffers: [
        {
          id: 'o-1',
          storeName: 'Example Store',
          currency: 'USD',
          currentPrice: 350,
          lastUpdated: '2026-05-01',
          inStock: true,
        },
      ],
    });

    const dropResult = applyManualPriceLog(product, {
      recordId: 'h-3',
      activityId: 'act-3',
      fallbackOfferId: 'o-new',
      price: 325,
      date: '2026-05-10',
      storeName: 'Example Store',
      recordedAtIso: '2026-05-10T12:00:00.000Z',
    });

    expect(dropResult.isLatestChronological).toBe(true);
    expect(dropResult.updatedProduct.currentPrice).toBe(325);
    expect(dropResult.updatedProduct.previousPrice).toBe(350);
    expect(dropResult.newActivity.type).toBe('price_drop');
    expect(dropResult.newActivity.previousPrice).toBe(350);
    expect(dropResult.updatedProduct.storeOffers[0].currentPrice).toBe(325);
    expect(dropResult.updatedProduct.storeOffers[0].lastUpdated).toBe('2026-05-10');

    // Subsequent latest entry hitting target from a new store creates offer and emits target_reached
    const targetHitResult = applyManualPriceLog(dropResult.updatedProduct, {
      recordId: 'h-4',
      activityId: 'act-4',
      fallbackOfferId: 'o-2',
      price: 305,
      date: '2026-05-12',
      storeName: 'Best Buy',
      recordedAtIso: '2026-05-12T12:00:00.000Z',
    });

    expect(targetHitResult.isLatestChronological).toBe(true);
    expect(targetHitResult.updatedProduct.currentPrice).toBe(305);
    expect(targetHitResult.updatedProduct.previousPrice).toBe(325);
    expect(targetHitResult.newActivity.type).toBe('target_reached');
    expect(targetHitResult.updatedProduct.storeOffers).toHaveLength(2);
    expect(targetHitResult.updatedProduct.storeOffers[1]).toMatchObject({
      id: 'o-2',
      storeName: 'Best Buy',
      currentPrice: 305,
      lastUpdated: '2026-05-12',
    });
  });

  it('suppresses false drop/increase/target activities and protects newer store offers on backdated entries', () => {
    const product = makeProduct({
      currentPrice: 340,
      previousPrice: null,
      targetPrice: 310,
      priceHistory: [
        { id: 'h-latest', date: '2026-05-15', price: 340, storeName: 'Example Store', currency: 'USD', sequence: 1 },
      ],
      storeOffers: [
        {
          id: 'o-1',
          storeName: 'Example Store',
          currency: 'USD',
          currentPrice: 340,
          lastUpdated: '2026-05-15',
          inStock: true,
        },
      ],
    });

    // Backdated entry below target price (290 <= 310) and much lower than 340
    const backdatedLow = applyManualPriceLog(product, {
      recordId: 'h-old-low',
      activityId: 'act-old-low',
      fallbackOfferId: 'o-unused',
      price: 290,
      date: '2026-04-20',
      storeName: 'Example Store',
      note: 'Spring sale archive',
      recordedAtIso: '2026-05-16T09:00:00.000Z',
    });

    expect(backdatedLow.isLatestChronological).toBe(false);
    expect(backdatedLow.updatedProduct.currentPrice).toBe(340);
    expect(backdatedLow.updatedProduct.previousPrice).toBe(290);
    // Must NOT emit false target_reached or price_drop/price_increase
    expect(backdatedLow.newActivity.type).toBe('manual_update');
    expect(backdatedLow.newActivity.previousPrice).toBeUndefined();
    // Must NOT overwrite newer 2026-05-15 store offer with 290 from 2026-04-20
    expect(backdatedLow.updatedProduct.storeOffers[0].currentPrice).toBe(340);
    expect(backdatedLow.updatedProduct.storeOffers[0].lastUpdated).toBe('2026-05-15');

    // Backdated entry higher than currentPrice (410 > 340) also must NOT emit price_increase
    const backdatedHigh = applyManualPriceLog(backdatedLow.updatedProduct, {
      recordId: 'h-older-high',
      activityId: 'act-older-high',
      fallbackOfferId: 'o-unused-2',
      price: 410,
      date: '2026-04-01',
      storeName: 'Example Store',
      recordedAtIso: '2026-05-16T09:05:00.000Z',
    });

    expect(backdatedHigh.isLatestChronological).toBe(false);
    expect(backdatedHigh.updatedProduct.currentPrice).toBe(340);
    expect(backdatedHigh.newActivity.type).toBe('manual_update');
    expect(backdatedHigh.newActivity.previousPrice).toBeUndefined();
    expect(backdatedHigh.updatedProduct.storeOffers[0].currentPrice).toBe(340);
  });
});

