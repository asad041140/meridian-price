import type {
  CurrencyCode,
  PriceRecord,
  StoreOffer,
  TimeRangeFilter,
  TrackedProduct,
  TrackingActivity,
} from '../types/priceTracker';
import { convertWithReferenceRate } from './currency';

export interface PriceHistoryStats {
  min: number;
  max: number;
  avg: number;
  latest: number;
  changeAmount: number;
  changePercent: number;
  count: number;
}

export interface TargetStatus {
  hasTarget: boolean;
  targetPrice: number | null;
  difference: number; // current - target (negative or 0 means reached)
  percentAway: number;
  reached: boolean;
}

export interface NormalizedStoreOffer extends StoreOffer {
  convertedPrice: number;
  targetCurrency: CurrencyCode;
  requiresConversion: boolean;
}

export function formatLocalDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDate(dateStr: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day, 0, 0, 0, 0);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

export function comparePriceRecordsAsc(a: PriceRecord, b: PriceRecord): number {
  const dateDiff = a.date.localeCompare(b.date);
  if (dateDiff !== 0) return dateDiff;

  const seqA = typeof a.sequence === 'number' ? a.sequence : null;
  const seqB = typeof b.sequence === 'number' ? b.sequence : null;
  if (seqA !== null && seqB !== null && seqA !== seqB) {
    return seqA - seqB;
  }
  if (seqA !== null && seqB === null) return 1;
  if (seqA === null && seqB !== null) return -1;

  const timeA = a.recordedAt ?? '';
  const timeB = b.recordedAt ?? '';
  if (timeA !== timeB) {
    return timeA.localeCompare(timeB);
  }

  return a.id.localeCompare(b.id);
}

export function comparePriceRecordsDesc(a: PriceRecord, b: PriceRecord): number {
  return comparePriceRecordsAsc(b, a);
}

export function filterHistoryByRange(
  history: PriceRecord[],
  range: TimeRangeFilter,
  referenceCurrency?: CurrencyCode,
  referenceNow: Date = new Date()
): PriceRecord[] {
  const sorted = [...history].sort(comparePriceRecordsAsc);

  const todayStart = new Date(
    referenceNow.getFullYear(),
    referenceNow.getMonth(),
    referenceNow.getDate(),
    0,
    0,
    0,
    0
  );
  let cutoffDate: Date | null = null;

  if (range === '7d') {
    cutoffDate = new Date(todayStart);
    cutoffDate.setDate(cutoffDate.getDate() - 7);
  } else if (range === '30d') {
    cutoffDate = new Date(todayStart);
    cutoffDate.setDate(cutoffDate.getDate() - 30);
  } else if (range === '90d') {
    cutoffDate = new Date(todayStart);
    cutoffDate.setDate(cutoffDate.getDate() - 90);
  } else if (range === '1y') {
    cutoffDate = new Date(todayStart);
    cutoffDate.setFullYear(cutoffDate.getFullYear() - 1);
  }

  const filtered = cutoffDate
    ? sorted.filter((record) => {
        const parsed = parseLocalDate(record.date);
        if (!parsed) return false;
        return parsed.getTime() >= cutoffDate!.getTime();
      })
    : sorted;

  // Never combine mixed currencies in chart series without conversion
  if (referenceCurrency) {
    return filtered.map((record) =>
      record.currency === referenceCurrency
        ? record
        : {
            ...record,
            price: convertWithReferenceRate(record.price, record.currency, referenceCurrency),
            currency: referenceCurrency,
          }
    );
  }

  return filtered;
}

export function computeHistoryStats(
  history: PriceRecord[],
  targetCurrency: CurrencyCode
): PriceHistoryStats | null {
  if (history.length === 0) {
    return null;
  }

  const normalized = [...history]
    .sort(comparePriceRecordsAsc)
    .map((item) =>
      item.currency === targetCurrency
        ? item.price
        : convertWithReferenceRate(item.price, item.currency, targetCurrency)
    );

  const min = Math.min(...normalized);
  const max = Math.max(...normalized);
  const sum = normalized.reduce((acc, value) => acc + value, 0);
  const avg = sum / normalized.length;
  const first = normalized[0];
  const latest = normalized[normalized.length - 1];
  const changeAmount = latest - first;
  const changePercent = first > 0 ? (changeAmount / first) * 100 : 0;

  return {
    min,
    max,
    avg,
    latest,
    changeAmount,
    changePercent,
    count: normalized.length,
  };
}

export function getProductPriceDelta(product: TrackedProduct): {
  delta: number;
  percent: number;
  direction: 'down' | 'up' | 'flat';
} {
  if (product.previousPrice === null || product.previousPrice === undefined) {
    return { delta: 0, percent: 0, direction: 'flat' };
  }
  const delta = product.currentPrice - product.previousPrice;
  const percent =
    product.previousPrice > 0 ? (delta / product.previousPrice) * 100 : 0;
  const direction = delta < -0.001 ? 'down' : delta > 0.001 ? 'up' : 'flat';
  return { delta, percent, direction };
}

export function getTargetStatus(product: TrackedProduct): TargetStatus {
  if (product.targetPrice === null || product.targetPrice <= 0) {
    return {
      hasTarget: false,
      targetPrice: null,
      difference: 0,
      percentAway: 0,
      reached: false,
    };
  }
  const difference = product.currentPrice - product.targetPrice;
  const percentAway =
    product.targetPrice > 0 ? (difference / product.targetPrice) * 100 : 0;
  return {
    hasTarget: true,
    targetPrice: product.targetPrice,
    difference,
    percentAway,
    reached: product.currentPrice <= product.targetPrice,
  };
}

export function getNormalizedStoreOffers(
  product: TrackedProduct,
  comparisonCurrency: CurrencyCode = product.currency
): {
  offers: NormalizedStoreOffer[];
  cheapestOffer: NormalizedStoreOffer | null;
  hasMixedCurrencies: boolean;
} {
  const baseOffers: StoreOffer[] =
    product.storeOffers.length > 0
      ? product.storeOffers
      : [
          {
            id: `primary-${product.id}`,
            storeName: product.storeName,
            storeUrl: product.productUrl,
            currency: product.currency,
            currentPrice: product.currentPrice,
            lastUpdated: Number.isNaN(new Date(product.updatedAt).getTime())
              ? formatLocalDate()
              : formatLocalDate(new Date(product.updatedAt)),
            inStock: true,
            isDemoData: product.isDemoData,
          },
        ];

  const hasMixedCurrencies = baseOffers.some(
    (offer) => offer.currency !== comparisonCurrency
  );

  const normalized: NormalizedStoreOffer[] = baseOffers
    .map((offer) => ({
      ...offer,
      convertedPrice:
        offer.currency === comparisonCurrency
          ? offer.currentPrice
          : convertWithReferenceRate(
              offer.currentPrice,
              offer.currency,
              comparisonCurrency
            ),
      targetCurrency: comparisonCurrency,
      requiresConversion: offer.currency !== comparisonCurrency,
    }))
    .sort((a, b) => a.convertedPrice - b.convertedPrice);

  return {
    offers: normalized,
    cheapestOffer: normalized[0] ?? null,
    hasMixedCurrencies,
  };
}

export function synchronizeStoreOffersAfterHistoryDelete(
  product: TrackedProduct,
  deletedRecord: PriceRecord,
  nextHistoryAsc: PriceRecord[]
): StoreOffer[] {
  const deletedStoreLower = deletedRecord.storeName.trim().toLowerCase();
  const matchingOfferIdx = product.storeOffers.findIndex(
    (offer) => offer.storeName.trim().toLowerCase() === deletedStoreLower
  );
  if (matchingOfferIdx < 0) {
    return product.storeOffers;
  }

  const offer = product.storeOffers[matchingOfferIdx];
  const remainingForStore = nextHistoryAsc.filter(
    (record) => record.storeName.trim().toLowerCase() === deletedStoreLower
  );

  if (remainingForStore.length > 0) {
    const latestForStore = remainingForStore[remainingForStore.length - 1];
    const currencyMatches =
      offer.currency === deletedRecord.currency &&
      offer.currency === latestForStore.currency;
    const offerIsNotNewer = offer.lastUpdated <= deletedRecord.date;
    const offerMatchedDeleted =
      offer.lastUpdated === deletedRecord.date &&
      Math.abs(offer.currentPrice - deletedRecord.price) < 0.0001;

    if (currencyMatches && (offerMatchedDeleted || offerIsNotNewer)) {
      return product.storeOffers.map((item, idx) =>
        idx === matchingOfferIdx
          ? {
              ...item,
              currentPrice: latestForStore.price,
              lastUpdated: latestForStore.date,
            }
          : item
      );
    }
    return product.storeOffers;
  }

  // No remaining history records for this store: remove only if this offer directly
  // reflects the deleted record (same currency, date, and price) so unrelated offers remain intact.
  const offerDirectlyReflectsDeleted =
    offer.currency === deletedRecord.currency &&
    offer.lastUpdated === deletedRecord.date &&
    Math.abs(offer.currentPrice - deletedRecord.price) < 0.0001;

  if (offerDirectlyReflectsDeleted) {
    return product.storeOffers.filter((_, idx) => idx !== matchingOfferIdx);
  }

  return product.storeOffers;
}

export function nextPriceRecordSequence(history: readonly PriceRecord[]): number {
  let maxSeq = 0;
  for (const record of history) {
    if (typeof record.sequence === 'number' && record.sequence > maxSeq) {
      maxSeq = record.sequence;
    }
  }
  return maxSeq + 1;
}

function normalizeRecordPriceToCurrency(
  record: PriceRecord,
  targetCurrency: CurrencyCode
): number {
  return record.currency === targetCurrency
    ? record.price
    : convertWithReferenceRate(record.price, record.currency, targetCurrency);
}

/**
 * Removes a single price history record (preserving at least 1 entry),
 * recalculates currentPrice/previousPrice safely in product.currency
 * (converting via reference FX if a remaining record has a different currency),
 * and synchronizes affected store offers.
 */
export function resolveProductAfterHistoryDelete(
  product: TrackedProduct,
  recordId: string,
  updatedAtIso: string = new Date().toISOString()
): TrackedProduct | null {
  if (product.priceHistory.length <= 1) return null;

  const deletedRecord = product.priceHistory.find((r) => r.id === recordId);
  if (!deletedRecord) return null;

  const nextHistory = product.priceHistory
    .filter((r) => r.id !== recordId)
    .sort(comparePriceRecordsAsc);

  const latest = nextHistory[nextHistory.length - 1];
  const prior = nextHistory.length >= 2 ? nextHistory[nextHistory.length - 2] : null;
  const nextOffers = synchronizeStoreOffersAfterHistoryDelete(
    product,
    deletedRecord,
    nextHistory
  );

  return {
    ...product,
    currentPrice: normalizeRecordPriceToCurrency(latest, product.currency),
    previousPrice: prior
      ? normalizeRecordPriceToCurrency(prior, product.currency)
      : null,
    updatedAt: updatedAtIso,
    priceHistory: nextHistory,
    storeOffers: nextOffers,
  };
}

/**
 * Applies a manual dated price log to a product in chronological order.
 * Backdated entries update historical records without generating false
 * price-movement/target-reached activities or overwriting newer store offers.
 */
export function applyManualPriceLog(
  product: TrackedProduct,
  input: {
    recordId: string;
    activityId: string;
    fallbackOfferId: string;
    price: number;
    date: string;
    storeName: string;
    note?: string;
    recordedAtIso: string;
  }
): {
  updatedProduct: TrackedProduct;
  newActivity: TrackingActivity;
  isLatestChronological: boolean;
} {
  const newRecord: PriceRecord = {
    id: input.recordId,
    date: input.date,
    price: input.price,
    storeName: input.storeName,
    currency: product.currency,
    ...(input.note ? { note: input.note } : {}),
    isDemoData: false,
    recordedAt: input.recordedAtIso,
    sequence: nextPriceRecordSequence(product.priceHistory),
  };

  const nextHistory = [...product.priceHistory, newRecord].sort(comparePriceRecordsAsc);
  const latestRecord = nextHistory[nextHistory.length - 1];
  const priorRecord =
    nextHistory.length >= 2 ? nextHistory[nextHistory.length - 2] : null;
  const isLatestChronological = latestRecord.id === newRecord.id;

  const normalizedStoreLower = input.storeName.trim().toLowerCase();
  const existingOfferIdx = product.storeOffers.findIndex(
    (offer) => offer.storeName.trim().toLowerCase() === normalizedStoreLower
  );
  const nextOffers = [...product.storeOffers];
  if (existingOfferIdx >= 0) {
    if (input.date >= nextOffers[existingOfferIdx].lastUpdated) {
      nextOffers[existingOfferIdx] = {
        ...nextOffers[existingOfferIdx],
        currency: product.currency,
        currentPrice: input.price,
        lastUpdated: input.date,
        isDemoData: false,
      };
    }
  } else {
    nextOffers.push({
      id: input.fallbackOfferId,
      storeName: input.storeName.trim(),
      currency: product.currency,
      currentPrice: input.price,
      lastUpdated: input.date,
      inStock: true,
      isDemoData: false,
    });
  }

  const resolvedCurrentPrice = normalizeRecordPriceToCurrency(
    latestRecord,
    product.currency
  );
  const resolvedPreviousPrice = priorRecord
    ? normalizeRecordPriceToCurrency(priorRecord, product.currency)
    : null;

  const updatedProduct: TrackedProduct = {
    ...product,
    currentPrice: resolvedCurrentPrice,
    previousPrice: resolvedPreviousPrice,
    updatedAt: input.recordedAtIso,
    isDemoData: product.isDemoData && nextHistory.every((h) => h.isDemoData),
    priceHistory: nextHistory,
    storeOffers: nextOffers,
  };

  let actType: TrackingActivity['type'] = 'manual_update';
  let activityPreviousPrice: number | undefined;

  if (isLatestChronological) {
    const comparisonBaseline =
      resolvedPreviousPrice !== null ? resolvedPreviousPrice : product.currentPrice;
    const reachedTarget =
      updatedProduct.targetPrice !== null &&
      updatedProduct.currentPrice <= updatedProduct.targetPrice;

    if (reachedTarget) {
      actType = 'target_reached';
    } else if (input.price < comparisonBaseline) {
      actType = 'price_drop';
    } else if (input.price > comparisonBaseline) {
      actType = 'price_increase';
    } else {
      actType = 'manual_update';
    }
    activityPreviousPrice = comparisonBaseline;
  }

  const newActivity: TrackingActivity = {
    id: input.activityId,
    productId: product.id,
    productName: product.name,
    type: actType,
    storeName: input.storeName.trim(),
    currency: product.currency,
    price: input.price,
    ...(activityPreviousPrice !== undefined
      ? { previousPrice: activityPreviousPrice }
      : {}),
    timestamp: input.recordedAtIso,
    isDemoData: false,
  };

  return {
    updatedProduct,
    newActivity,
    isLatestChronological,
  };
}

export function upsertStoreOffer(
  existingOffers: readonly StoreOffer[],
  offerInput: {
    id: string;
    offerId?: string;
    storeName: string;
    storeUrl?: string;
    currency: CurrencyCode;
    currentPrice: number;
    inStock: boolean;
    lastUpdated: string;
  }
): StoreOffer[] {
  const nextOffers = [...existingOffers];

  if (offerInput.offerId) {
    const idxById = nextOffers.findIndex((o) => o.id === offerInput.offerId);
    if (idxById >= 0) {
      nextOffers[idxById] = {
        ...nextOffers[idxById],
        storeName: offerInput.storeName,
        storeUrl: offerInput.storeUrl,
        currency: offerInput.currency,
        currentPrice: offerInput.currentPrice,
        lastUpdated: offerInput.lastUpdated,
        inStock: offerInput.inStock,
        isDemoData: false,
      };
      return nextOffers;
    }
  }

  const normalizedName = offerInput.storeName.trim().toLowerCase();
  const idxByName = nextOffers.findIndex(
    (o) => o.storeName.trim().toLowerCase() === normalizedName
  );
  const nextOffer: StoreOffer = {
    id: idxByName >= 0 ? nextOffers[idxByName].id : offerInput.id,
    storeName: offerInput.storeName.trim(),
    storeUrl: offerInput.storeUrl,
    currency: offerInput.currency,
    currentPrice: offerInput.currentPrice,
    lastUpdated: offerInput.lastUpdated,
    inStock: offerInput.inStock,
    isDemoData: false,
  };

  if (idxByName >= 0) {
    nextOffers[idxByName] = nextOffer;
  } else {
    nextOffers.push(nextOffer);
  }

  return nextOffers;
}

export function removeStoreOffer(
  existingOffers: readonly StoreOffer[],
  offerId: string
): StoreOffer[] {
  return existingOffers.filter((offer) => offer.id !== offerId);
}

/**
 * Computes average tracked price safely without mixing raw numbers from different currencies.
 * Either filters to products matching `nativeCurrency` or converts all products into `convertToCurrency`.
 */
export function computeSafePortfolioAverage(
  products: TrackedProduct[],
  mode: { type: 'converted'; currency: CurrencyCode } | { type: 'native'; currency: CurrencyCode }
): { average: number | null; count: number; currency: CurrencyCode; isConverted: boolean } {
  if (products.length === 0) {
    return {
      average: null,
      count: 0,
      currency: mode.currency,
      isConverted: mode.type === 'converted',
    };
  }

  if (mode.type === 'native') {
    const matching = products.filter((p) => p.currency === mode.currency);
    if (matching.length === 0) {
      return { average: null, count: 0, currency: mode.currency, isConverted: false };
    }
    const sum = matching.reduce((acc, p) => acc + p.currentPrice, 0);
    return {
      average: sum / matching.length,
      count: matching.length,
      currency: mode.currency,
      isConverted: false,
    };
  }

  const convertedSum = products.reduce(
    (acc, p) => acc + convertWithReferenceRate(p.currentPrice, p.currency, mode.currency),
    0
  );
  return {
    average: convertedSum / products.length,
    count: products.length,
    currency: mode.currency,
    isConverted: true,
  };
}

export type ProductTrendFilter = 'all' | 'decreased' | 'increased' | 'target_reached';
export type ProductSortOption = 'updated' | 'name' | 'price_asc' | 'price_desc';

export function hasMultipleCurrencies(products: readonly TrackedProduct[]): boolean {
  if (products.length <= 1) return false;
  const firstCurrency = products[0].currency;
  return products.some((p) => p.currency !== firstCurrency);
}

export function filterProductsBySearchAndCriteria(
  products: readonly TrackedProduct[],
  criteria: {
    searchQuery: string;
    currencyFilter: CurrencyCode | 'ALL';
    categoryFilter: string;
    trendFilter: ProductTrendFilter;
  }
): TrackedProduct[] {
  const query = criteria.searchQuery.trim().toLowerCase();

  return products.filter((product) => {
    if (criteria.currencyFilter !== 'ALL' && product.currency !== criteria.currencyFilter) {
      return false;
    }
    if (criteria.categoryFilter !== 'ALL' && product.category !== criteria.categoryFilter) {
      return false;
    }

    if (criteria.trendFilter === 'decreased') {
      if (getProductPriceDelta(product).direction !== 'down') return false;
    } else if (criteria.trendFilter === 'increased') {
      if (getProductPriceDelta(product).direction !== 'up') return false;
    } else if (criteria.trendFilter === 'target_reached') {
      if (!getTargetStatus(product).reached) return false;
    }

    if (query) {
      const matchesName = product.name.toLowerCase().includes(query);
      const matchesStore = product.storeName.toLowerCase().includes(query);
      const matchesOfferStore = product.storeOffers.some((offer) =>
        offer.storeName.toLowerCase().includes(query)
      );
      const matchesNotes = product.notes?.toLowerCase().includes(query) ?? false;
      const matchesCat = product.category.toLowerCase().includes(query);
      const matchesCurrency = product.currency.toLowerCase().includes(query);
      if (
        !matchesName &&
        !matchesStore &&
        !matchesOfferStore &&
        !matchesNotes &&
        !matchesCat &&
        !matchesCurrency
      ) {
        return false;
      }
    }

    return true;
  });
}

/**
 * Sorts products cleanly. For price sorting:
 * - Single-currency collections compare native currentPrice directly.
 * - Mixed-currency collections compare converted reference values in `referenceCurrency`
 *   so raw numbers from different currencies are never compared directly.
 */
export function sortProducts(
  products: readonly TrackedProduct[],
  sortBy: ProductSortOption,
  referenceCurrency: CurrencyCode = 'USD'
): {
  items: TrackedProduct[];
  usedReferenceConversion: boolean;
  referenceCurrency: CurrencyCode;
} {
  const isPriceSort = sortBy === 'price_asc' || sortBy === 'price_desc';
  const isMixed = isPriceSort && hasMultipleCurrencies(products);

  const items = [...products].sort((a, b) => {
    if (sortBy === 'name') {
      return a.name.localeCompare(b.name);
    }
    if (sortBy === 'price_asc' || sortBy === 'price_desc') {
      const valA = isMixed
        ? convertWithReferenceRate(a.currentPrice, a.currency, referenceCurrency)
        : a.currentPrice;
      const valB = isMixed
        ? convertWithReferenceRate(b.currentPrice, b.currency, referenceCurrency)
        : b.currentPrice;
      const diff = sortBy === 'price_asc' ? valA - valB : valB - valA;
      if (Math.abs(diff) > 0.0001) {
        return diff;
      }
      return a.name.localeCompare(b.name);
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  return {
    items,
    usedReferenceConversion: isMixed,
    referenceCurrency,
  };
}
