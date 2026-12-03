import { createDemoActivities, createDemoProducts } from '../data/demoData';
import type {
  ActivityType,
  CurrencyCode,
  PriceRecord,
  StoreOffer,
  TrackedProduct,
  TrackingActivity,
} from '../types/priceTracker';
import { SUPPORTED_CURRENCIES } from './currency';
import { parseLocalDate } from './priceAnalytics';
import { validateHttpUrl, validateImageUrl } from './priceProvider';

const STORAGE_KEY = 'meridian_price_tracker_state_v1';
export const CURRENT_SCHEMA_VERSION = 1;

export interface PersistedTrackerState {
  products: TrackedProduct[];
  activities: TrackingActivity[];
  schemaVersion: number;
}

export type StorageErrorCode =
  | 'quota_exceeded'
  | 'storage_blocked'
  | 'invalid_data'
  | 'unknown';

export interface StorageSaveResult {
  ok: boolean;
  errorCode?: StorageErrorCode;
  errorMessage?: string;
}

export interface StorageLoadResult {
  state: PersistedTrackerState;
  source: 'stored' | 'demo_initial' | 'demo_fallback';
  errorCode?: StorageErrorCode;
  errorMessage?: string;
}

export type ValidationResult<T> =
  | { valid: true; data: T }
  | { valid: false; error: string };

const VALID_ACTIVITY_TYPES: ReadonlySet<string> = new Set<ActivityType>([
  'price_drop',
  'price_increase',
  'manual_update',
  'target_reached',
  'product_added',
  'store_offer_added',
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPositiveFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function isValidCurrency(value: unknown): value is CurrencyCode {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(SUPPORTED_CURRENCIES, value)
  );
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidIsoOrDateString(value: unknown): value is string {
  if (!isNonEmptyString(value)) return false;
  return !Number.isNaN(new Date(value).getTime());
}

function validatePriceRecord(
  raw: unknown,
  productIndex: number,
  recordIndex: number
): ValidationResult<PriceRecord> {
  if (!isPlainObject(raw)) {
    return {
      valid: false,
      error: `Product #${productIndex + 1}, price history #${recordIndex + 1} must be an object.`,
    };
  }
  if (!isNonEmptyString(raw.id)) {
    return {
      valid: false,
      error: `Product #${productIndex + 1}, price history #${recordIndex + 1} is missing an id.`,
    };
  }
  if (typeof raw.date !== 'string' || !parseLocalDate(raw.date)) {
    return {
      valid: false,
      error: `Product #${productIndex + 1}, price history #${recordIndex + 1} has an invalid YYYY-MM-DD date.`,
    };
  }
  if (!isPositiveFiniteNumber(raw.price)) {
    return {
      valid: false,
      error: `Product #${productIndex + 1}, price history #${recordIndex + 1} must have a positive finite price.`,
    };
  }
  if (!isNonEmptyString(raw.storeName)) {
    return {
      valid: false,
      error: `Product #${productIndex + 1}, price history #${recordIndex + 1} is missing storeName.`,
    };
  }
  if (!isValidCurrency(raw.currency)) {
    return {
      valid: false,
      error: `Product #${productIndex + 1}, price history #${recordIndex + 1} has an unsupported currency.`,
    };
  }
  if (raw.note !== undefined && typeof raw.note !== 'string') {
    return {
      valid: false,
      error: `Product #${productIndex + 1}, price history #${recordIndex + 1} has an invalid note.`,
    };
  }
  if (raw.recordedAt !== undefined && !isValidIsoOrDateString(raw.recordedAt)) {
    return {
      valid: false,
      error: `Product #${productIndex + 1}, price history #${recordIndex + 1} has an invalid recordedAt timestamp.`,
    };
  }
  if (
    raw.sequence !== undefined &&
    (typeof raw.sequence !== 'number' || !Number.isFinite(raw.sequence))
  ) {
    return {
      valid: false,
      error: `Product #${productIndex + 1}, price history #${recordIndex + 1} has an invalid sequence.`,
    };
  }

  return {
    valid: true,
    data: {
      id: raw.id.trim(),
      date: raw.date.trim(),
      price: raw.price,
      storeName: raw.storeName.trim(),
      currency: raw.currency,
      ...(typeof raw.note === 'string' && raw.note.trim() ? { note: raw.note.trim() } : {}),
      ...(typeof raw.isDemoData === 'boolean' ? { isDemoData: raw.isDemoData } : {}),
      ...(typeof raw.recordedAt === 'string' ? { recordedAt: raw.recordedAt } : {}),
      ...(typeof raw.sequence === 'number' ? { sequence: raw.sequence } : {}),
    },
  };
}

function validateStoreOffer(
  raw: unknown,
  productIndex: number,
  offerIndex: number
): ValidationResult<StoreOffer> {
  if (!isPlainObject(raw)) {
    return {
      valid: false,
      error: `Product #${productIndex + 1}, store offer #${offerIndex + 1} must be an object.`,
    };
  }
  if (!isNonEmptyString(raw.id)) {
    return {
      valid: false,
      error: `Product #${productIndex + 1}, store offer #${offerIndex + 1} is missing an id.`,
    };
  }
  if (!isNonEmptyString(raw.storeName)) {
    return {
      valid: false,
      error: `Product #${productIndex + 1}, store offer #${offerIndex + 1} is missing storeName.`,
    };
  }

  let normalizedStoreUrl: string | undefined;
  if (raw.storeUrl !== undefined && raw.storeUrl !== '') {
    if (typeof raw.storeUrl !== 'string') {
      return {
        valid: false,
        error: `Product #${productIndex + 1}, store offer #${offerIndex + 1} has an invalid storeUrl.`,
      };
    }
    const urlCheck = validateHttpUrl(raw.storeUrl, 'Store URL');
    if (!urlCheck.valid || !urlCheck.normalizedUrl) {
      return {
        valid: false,
        error: `Product #${productIndex + 1}, store offer #${offerIndex + 1}: ${urlCheck.error}`,
      };
    }
    normalizedStoreUrl = urlCheck.normalizedUrl;
  }

  if (!isValidCurrency(raw.currency)) {
    return {
      valid: false,
      error: `Product #${productIndex + 1}, store offer #${offerIndex + 1} has an unsupported currency.`,
    };
  }
  if (!isPositiveFiniteNumber(raw.currentPrice)) {
    return {
      valid: false,
      error: `Product #${productIndex + 1}, store offer #${offerIndex + 1} must have a positive finite price.`,
    };
  }
  if (typeof raw.lastUpdated !== 'string' || !parseLocalDate(raw.lastUpdated)) {
    return {
      valid: false,
      error: `Product #${productIndex + 1}, store offer #${offerIndex + 1} has an invalid lastUpdated date.`,
    };
  }

  return {
    valid: true,
    data: {
      id: raw.id.trim(),
      storeName: raw.storeName.trim(),
      ...(normalizedStoreUrl ? { storeUrl: normalizedStoreUrl } : {}),
      currency: raw.currency,
      currentPrice: raw.currentPrice,
      lastUpdated: raw.lastUpdated.trim(),
      inStock: typeof raw.inStock === 'boolean' ? raw.inStock : true,
      ...(typeof raw.isDemoData === 'boolean' ? { isDemoData: raw.isDemoData } : {}),
    },
  };
}

function validateProduct(
  raw: unknown,
  index: number
): ValidationResult<TrackedProduct> {
  if (!isPlainObject(raw)) {
    return { valid: false, error: `Product #${index + 1} must be an object.` };
  }
  if (!isNonEmptyString(raw.id)) {
    return { valid: false, error: `Product #${index + 1} is missing a valid id.` };
  }
  if (!isNonEmptyString(raw.name)) {
    return { valid: false, error: `Product #${index + 1} is missing a valid name.` };
  }
  if (typeof raw.category !== 'string') {
    return { valid: false, error: `Product #${index + 1} is missing category.` };
  }
  if (typeof raw.productUrl !== 'string') {
    return { valid: false, error: `Product #${index + 1} is missing productUrl.` };
  }
  const productUrlCheck = validateHttpUrl(raw.productUrl, 'Product URL');
  if (!productUrlCheck.valid || !productUrlCheck.normalizedUrl) {
    return {
      valid: false,
      error: `Product "${raw.name}": ${productUrlCheck.error}`,
    };
  }
  if (!isNonEmptyString(raw.storeName)) {
    return { valid: false, error: `Product "${raw.name}" is missing storeName.` };
  }
  if (!isValidCurrency(raw.currency)) {
    return {
      valid: false,
      error: `Product "${raw.name}" uses unsupported currency "${String(raw.currency)}".`,
    };
  }
  if (!isPositiveFiniteNumber(raw.currentPrice)) {
    return {
      valid: false,
      error: `Product "${raw.name}" must have a positive finite currentPrice.`,
    };
  }

  let previousPrice: number | null = null;
  if (raw.previousPrice !== undefined && raw.previousPrice !== null) {
    if (!isPositiveFiniteNumber(raw.previousPrice)) {
      return {
        valid: false,
        error: `Product "${raw.name}" has an invalid previousPrice.`,
      };
    }
    previousPrice = raw.previousPrice;
  }

  let targetPrice: number | null = null;
  if (raw.targetPrice !== undefined && raw.targetPrice !== null) {
    if (!isPositiveFiniteNumber(raw.targetPrice)) {
      return {
        valid: false,
        error: `Product "${raw.name}" has an invalid targetPrice.`,
      };
    }
    targetPrice = raw.targetPrice;
  }

  let safeImageUrl: string | undefined;
  if (raw.imageUrl !== undefined && raw.imageUrl !== '') {
    if (typeof raw.imageUrl !== 'string') {
      return {
        valid: false,
        error: `Product "${raw.name}" has an invalid imageUrl.`,
      };
    }
    const imgCheck = validateImageUrl(raw.imageUrl);
    if (!imgCheck.valid) {
      return {
        valid: false,
        error: `Product "${raw.name}": ${imgCheck.error}`,
      };
    }
    safeImageUrl = imgCheck.normalizedUrl;
  }

  if (raw.notes !== undefined && typeof raw.notes !== 'string') {
    return {
      valid: false,
      error: `Product "${raw.name}" has invalid notes.`,
    };
  }
  if (!isValidIsoOrDateString(raw.createdAt) || !isValidIsoOrDateString(raw.updatedAt)) {
    return {
      valid: false,
      error: `Product "${raw.name}" has invalid createdAt or updatedAt timestamps.`,
    };
  }
  if (!Array.isArray(raw.priceHistory)) {
    return {
      valid: false,
      error: `Product "${raw.name}" must include a priceHistory array.`,
    };
  }
  if (!Array.isArray(raw.storeOffers)) {
    return {
      valid: false,
      error: `Product "${raw.name}" must include a storeOffers array.`,
    };
  }

  const normalizedHistory: PriceRecord[] = [];
  for (let i = 0; i < raw.priceHistory.length; i += 1) {
    const res = validatePriceRecord(raw.priceHistory[i], index, i);
    if (!res.valid) return res;
    normalizedHistory.push(res.data);
  }

  const normalizedOffers: StoreOffer[] = [];
  for (let i = 0; i < raw.storeOffers.length; i += 1) {
    const res = validateStoreOffer(raw.storeOffers[i], index, i);
    if (!res.valid) return res;
    normalizedOffers.push(res.data);
  }

  return {
    valid: true,
    data: {
      id: raw.id.trim(),
      name: raw.name.trim(),
      category: raw.category.trim() || 'Other',
      productUrl: productUrlCheck.normalizedUrl,
      storeName: raw.storeName.trim(),
      currency: raw.currency,
      currentPrice: raw.currentPrice,
      previousPrice,
      targetPrice,
      ...(safeImageUrl ? { imageUrl: safeImageUrl } : {}),
      ...(typeof raw.notes === 'string' && raw.notes.trim() ? { notes: raw.notes.trim() } : {}),
      isDemoData: typeof raw.isDemoData === 'boolean' ? raw.isDemoData : false,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
      priceHistory: normalizedHistory,
      storeOffers: normalizedOffers,
    },
  };
}

function validateActivity(
  raw: unknown,
  index: number
): ValidationResult<TrackingActivity> {
  if (!isPlainObject(raw)) {
    return { valid: false, error: `Activity #${index + 1} must be an object.` };
  }
  if (
    !isNonEmptyString(raw.id) ||
    !isNonEmptyString(raw.productId) ||
    !isNonEmptyString(raw.productName) ||
    !isNonEmptyString(raw.storeName)
  ) {
    return { valid: false, error: `Activity #${index + 1} is missing required text fields.` };
  }
  if (typeof raw.type !== 'string' || !VALID_ACTIVITY_TYPES.has(raw.type)) {
    return { valid: false, error: `Activity #${index + 1} has an invalid activity type.` };
  }
  if (!isValidCurrency(raw.currency)) {
    return { valid: false, error: `Activity #${index + 1} has an unsupported currency.` };
  }
  if (!isPositiveFiniteNumber(raw.price)) {
    return { valid: false, error: `Activity #${index + 1} must have a positive finite price.` };
  }
  if (raw.previousPrice !== undefined && !isPositiveFiniteNumber(raw.previousPrice)) {
    return { valid: false, error: `Activity #${index + 1} has an invalid previousPrice.` };
  }
  if (!isValidIsoOrDateString(raw.timestamp)) {
    return { valid: false, error: `Activity #${index + 1} has an invalid timestamp.` };
  }

  return {
    valid: true,
    data: {
      id: raw.id.trim(),
      productId: raw.productId.trim(),
      productName: raw.productName.trim(),
      type: raw.type as ActivityType,
      storeName: raw.storeName.trim(),
      currency: raw.currency,
      price: raw.price,
      ...(typeof raw.previousPrice === 'number' ? { previousPrice: raw.previousPrice } : {}),
      timestamp: raw.timestamp,
      isDemoData: typeof raw.isDemoData === 'boolean' ? raw.isDemoData : false,
    },
  };
}

export function validateTrackerPayload(
  raw: unknown,
  options?: { requireSchemaVersion?: boolean }
): ValidationResult<PersistedTrackerState> {
  if (!isPlainObject(raw)) {
    return { valid: false, error: 'Data root must be a JSON object.' };
  }

  if (options?.requireSchemaVersion) {
    if (typeof raw.schemaVersion !== 'number' || raw.schemaVersion !== CURRENT_SCHEMA_VERSION) {
      return {
        valid: false,
        error: `Unsupported or missing schemaVersion. Expected schemaVersion ${CURRENT_SCHEMA_VERSION}.`,
      };
    }
  } else if (
    raw.schemaVersion !== undefined &&
    raw.schemaVersion !== CURRENT_SCHEMA_VERSION
  ) {
    return {
      valid: false,
      error: `Unsupported schemaVersion: ${String(raw.schemaVersion)}.`,
    };
  }

  if (!Array.isArray(raw.products)) {
    return { valid: false, error: 'Payload does not contain a valid products array.' };
  }

  const seenIds = new Set<string>();
  const validatedProducts: TrackedProduct[] = [];
  for (let i = 0; i < raw.products.length; i += 1) {
    const res = validateProduct(raw.products[i], i);
    if (!res.valid) return res;
    if (seenIds.has(res.data.id)) {
      return {
        valid: false,
        error: `Duplicate product id "${res.data.id}" found in payload.`,
      };
    }
    seenIds.add(res.data.id);
    validatedProducts.push(res.data);
  }

  const validatedActivities: TrackingActivity[] = [];
  if (raw.activities !== undefined) {
    if (!Array.isArray(raw.activities)) {
      return { valid: false, error: 'Payload activities field must be an array.' };
    }
    for (let i = 0; i < raw.activities.length; i += 1) {
      const res = validateActivity(raw.activities[i], i);
      if (!res.valid) return res;
      validatedActivities.push(res.data);
    }
  }

  return {
    valid: true,
    data: {
      products: validatedProducts,
      activities: validatedActivities,
      schemaVersion: CURRENT_SCHEMA_VERSION,
    },
  };
}

export function classifyStorageError(error: unknown): {
  code: StorageErrorCode;
  message: string;
} {
  const errObj =
    typeof error === 'object' && error !== null
      ? (error as { name?: unknown; code?: unknown; message?: unknown })
      : null;
  const name = typeof errObj?.name === 'string' ? errObj.name : '';
  const numericCode = typeof errObj?.code === 'number' ? errObj.code : null;
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof errObj?.message === 'string'
        ? errObj.message
        : String(error ?? '');

  if (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    name === 'QUOTA_EXCEEDED_ERR' ||
    numericCode === 22 ||
    numericCode === 1014 ||
    /quota/i.test(rawMessage)
  ) {
    return {
      code: 'quota_exceeded',
      message:
        'Browser storage quota exceeded. Changes are active in memory for this session only — export a JSON backup or remove older items before closing.',
    };
  }

  if (
    name === 'SecurityError' ||
    /access is denied|storage is disabled|localstorage.*not available|insecure|cookie/i.test(
      rawMessage
    )
  ) {
    return {
      code: 'storage_blocked',
      message:
        'Browser LocalStorage is blocked or unavailable in this context. Changes stay in memory for this session only and will not persist across reloads.',
    };
  }

  if (
    error instanceof SyntaxError ||
    rawMessage.startsWith('Invalid persisted tracker data:')
  ) {
    return {
      code: 'invalid_data',
      message: rawMessage || 'Saved LocalStorage data could not be parsed or validated.',
    };
  }

  return {
    code: 'unknown',
    message:
      rawMessage ||
      'Unable to access browser LocalStorage. Changes remain in memory for this session.',
  };
}

function createDemoPersistedState(): PersistedTrackerState {
  return {
    products: createDemoProducts(),
    activities: createDemoActivities(),
    schemaVersion: CURRENT_SCHEMA_VERSION,
  };
}

export function saveTrackerState(state: PersistedTrackerState): StorageSaveResult {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return {
        ok: false,
        errorCode: 'storage_blocked',
        errorMessage:
          'Browser LocalStorage is unavailable. Changes stay in memory for this session only.',
      };
    }
    const serialized = JSON.stringify(state);
    window.localStorage.setItem(STORAGE_KEY, serialized);
    return { ok: true };
  } catch (error) {
    console.error('Failed to save tracker state to localStorage:', error);
    const classified = classifyStorageError(error);
    return {
      ok: false,
      errorCode: classified.code,
      errorMessage: classified.message,
    };
  }
}

export function loadTrackerStateWithStatus(): StorageLoadResult {
  let raw: string | null = null;
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return {
        state: createDemoPersistedState(),
        source: 'demo_fallback',
        errorCode: 'storage_blocked',
        errorMessage:
          'Browser LocalStorage is unavailable. Showing temporary DEMO DATA in memory only.',
      };
    }
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    console.error('Failed to access localStorage during load:', error);
    const classified = classifyStorageError(error);
    return {
      state: createDemoPersistedState(),
      source: 'demo_fallback',
      errorCode: classified.code,
      errorMessage: classified.message,
    };
  }

  if (!raw) {
    const initial = createDemoPersistedState();
    const saveResult = saveTrackerState(initial);
    return {
      state: initial,
      source: 'demo_initial',
      ...(saveResult.ok
        ? {}
        : {
            errorCode: saveResult.errorCode,
            errorMessage: saveResult.errorMessage,
          }),
    };
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    const validation = validateTrackerPayload(parsed, { requireSchemaVersion: false });
    if (!validation.valid) {
      throw new Error(`Invalid persisted tracker data: ${validation.error}`);
    }
    return {
      state: validation.data,
      source: 'stored',
    };
  } catch (error) {
    console.error('Failed to load tracker state from localStorage:', error);
    const classified = classifyStorageError(error);
    return {
      state: createDemoPersistedState(),
      source: 'demo_fallback',
      errorCode: classified.code === 'unknown' ? 'invalid_data' : classified.code,
      errorMessage: classified.message,
    };
  }
}

export function loadTrackerState(): PersistedTrackerState {
  return loadTrackerStateWithStatus().state;
}

export function resetToDemoState(): {
  state: PersistedTrackerState;
  saveResult: StorageSaveResult;
} {
  const next = createDemoPersistedState();
  const saveResult = saveTrackerState(next);
  return { state: next, saveResult };
}

export function clearAllTrackerState(): {
  state: PersistedTrackerState;
  saveResult: StorageSaveResult;
} {
  const empty: PersistedTrackerState = {
    products: [],
    activities: [],
    schemaVersion: CURRENT_SCHEMA_VERSION,
  };
  const saveResult = saveTrackerState(empty);
  return { state: empty, saveResult };
}
