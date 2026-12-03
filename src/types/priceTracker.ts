export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'PKR' | 'INR' | 'CAD' | 'AUD';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  name: string;
  locale: string;
  decimals: number;
  /** Reference units per 1 USD (used only when explicit conversion is enabled). */
  referencePerUsd: number;
}

export interface PriceRecord {
  id: string;
  date: string; // YYYY-MM-DD
  price: number;
  storeName: string;
  currency: CurrencyCode;
  note?: string;
  isDemoData?: boolean;
  recordedAt?: string; // ISO timestamp for deterministic same-date ordering
  sequence?: number; // Monotonic tie-breaker for records logged in rapid succession
}

export interface StoreOffer {
  id: string;
  storeName: string;
  storeUrl?: string;
  currency: CurrencyCode;
  currentPrice: number;
  lastUpdated: string; // YYYY-MM-DD
  inStock: boolean;
  isDemoData?: boolean;
}

export interface TrackedProduct {
  id: string;
  name: string;
  category: string;
  productUrl: string;
  storeName: string;
  currency: CurrencyCode;
  currentPrice: number;
  previousPrice: number | null;
  targetPrice: number | null;
  imageUrl?: string;
  notes?: string;
  isDemoData: boolean;
  createdAt: string; // ISO string
  updatedAt: string; // ISO string
  priceHistory: PriceRecord[];
  storeOffers: StoreOffer[];
}

export type ActivityType =
  | 'price_drop'
  | 'price_increase'
  | 'manual_update'
  | 'target_reached'
  | 'product_added'
  | 'store_offer_added';

export interface TrackingActivity {
  id: string;
  productId: string;
  productName: string;
  type: ActivityType;
  storeName: string;
  currency: CurrencyCode;
  price: number;
  previousPrice?: number;
  timestamp: string; // ISO string
  isDemoData: boolean;
}

export type TimeRangeFilter = '7d' | '30d' | '90d' | '1y' | 'all';

export type AppView =
  | 'dashboard'
  | 'products'
  | 'comparisons'
  | 'targets'
  | 'data-api'
  | 'product-detail';

export interface ProductFormInput {
  name: string;
  category: string;
  productUrl: string;
  storeName: string;
  currency: CurrencyCode;
  currentPrice: number;
  targetPrice: number | null;
  imageUrl?: string;
  notes?: string;
}
