import { describe, expect, it } from 'vitest';
import { safeInternalRedirect } from './safeInternalRedirect';

describe('safeInternalRedirect', () => {
  it('keeps a local route, query, and fragment', () => {
    expect(safeInternalRedirect('/checkout?buyNow=product-1#address'))
      .toBe('/checkout?buyNow=product-1#address');
  });

  it.each([
    'https://attacker.example/path',
    '//attacker.example/path',
    '///attacker.example/path',
    '/\\attacker.example/path',
    'javascript:alert(1)',
    'checkout',
    null,
    42,
  ])('falls back to the home page for an unsafe redirect: %s', candidate => {
    expect(safeInternalRedirect(candidate)).toBe('/');
  });

  it('normalizes same-origin absolute paths back to a local route', () => {
    expect(safeInternalRedirect('/products/item?ref=login'))
      .toBe('/products/item?ref=login');
  });
});
