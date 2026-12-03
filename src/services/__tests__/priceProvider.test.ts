import { describe, expect, it } from 'vitest';
import type { TrackedProduct } from '../../types/priceTracker';
import {
  findDuplicateProductsByUrl,
  getSafeExternalUrl,
  getSafeImageUrl,
  normalizeProductUrlForComparison,
  validateHttpUrl,
  validateImageUrl,
} from '../priceProvider';

function makeProduct(id: string, name: string, productUrl: string): TrackedProduct {
  return {
    id,
    name,
    category: 'Audio',
    productUrl,
    storeName: 'Store',
    currency: 'USD',
    currentPrice: 100,
    previousPrice: null,
    targetPrice: null,
    isDemoData: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    priceHistory: [],
    storeOffers: [],
  };
}

describe('URL sanitization and duplicate product detection', () => {
  it('accepts valid HTTP/HTTPS external URLs and rejects unsafe schemes or protocol-relative URLs', () => {
    expect(validateHttpUrl('https://www.amazon.com/dp/B09XS7JWHH')).toMatchObject({
      valid: true,
      normalizedUrl: 'https://www.amazon.com/dp/B09XS7JWHH',
    });
    expect(validateHttpUrl('http://shop.example.org/item?id=1')).toMatchObject({
      valid: true,
    });

    const unsafeUrls = [
      '',
      '   ',
      'javascript:alert(1)',
      '  JaVaScRiPt:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      'file:///etc/passwd',
      'blob:https://example.com/123',
      '//evil.example.com/phish',
      'ftp://files.example.com/item',
      'not a valid url',
    ];
    for (const url of unsafeUrls) {
      expect(validateHttpUrl(url).valid).toBe(false);
      expect(getSafeExternalUrl(url)).toBeNull();
    }
  });

  it('sanitizes image URLs allowing HTTP/HTTPS or clean local assets while rejecting dangerous inputs', () => {
    expect(validateImageUrl('')).toEqual({ valid: true, normalizedUrl: undefined });
    expect(validateImageUrl('/src/assets/images/headphones.jpg')).toEqual({
      valid: true,
      normalizedUrl: '/src/assets/images/headphones.jpg',
    });
    expect(validateImageUrl('https://cdn.example.com/img.png').valid).toBe(true);

    expect(validateImageUrl('//evil.com/img.png').valid).toBe(false);
    expect(validateImageUrl('/src/../secret.png').valid).toBe(false);
    expect(validateImageUrl('javascript:alert(1)').valid).toBe(false);
    expect(validateImageUrl('data:image/svg+xml,<svg></svg>').valid).toBe(false);

    expect(getSafeImageUrl('javascript:alert(1)')).toBeUndefined();
    expect(getSafeImageUrl('//evil.com/img.png')).toBeUndefined();
    expect(getSafeImageUrl('/src/assets/images/ok.jpg')).toBe('/src/assets/images/ok.jpg');
  });

  it('normalizes equivalent product URLs consistently while separating distinct products or stores', () => {
    const base = normalizeProductUrlForComparison(
      'https://www.Amazon.com/dp/B09XS7JWHH/?b=2&a=1#reviews'
    );
    const variant = normalizeProductUrlForComparison(
      'http://amazon.com/dp/B09XS7JWHH?a=1&b=2'
    );
    expect(base).toBe('amazon.com/dp/B09XS7JWHH?a=1&b=2');
    expect(variant).toBe(base);

    const differentPath = normalizeProductUrlForComparison(
      'https://www.amazon.com/dp/OTHER?a=1&b=2'
    );
    expect(differentPath).not.toBe(base);

    const differentStore = normalizeProductUrlForComparison(
      'https://www.bestbuy.com/dp/B09XS7JWHH?a=1&b=2'
    );
    expect(differentStore).not.toBe(base);
  });

  it('detects duplicate product URLs and supports excluding the edited product id', () => {
    const existing: TrackedProduct[] = [
      makeProduct('p-1', 'Sony XM5', 'https://www.amazon.com/dp/B09XS7JWHH/'),
      makeProduct('p-2', 'Keychron Q1', 'https://zahcomputers.pk/product/keychron-q1-pro'),
    ];

    const matches = findDuplicateProductsByUrl(
      existing,
      'https://amazon.com/dp/B09XS7JWHH#top'
    );
    expect(matches.map((m) => m.id)).toEqual(['p-1']);

    // Editing the same product should not flag itself as a duplicate
    expect(
      findDuplicateProductsByUrl(existing, 'https://amazon.com/dp/B09XS7JWHH', 'p-1')
    ).toEqual([]);

    // Same product from a different store with its own URL is allowed without duplicate warning
    expect(
      findDuplicateProductsByUrl(existing, 'https://www.bestbuy.com/site/sony-xm5/12345')
    ).toEqual([]);
  });
});
