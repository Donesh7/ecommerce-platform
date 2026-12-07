import { describe, expect, it, vi } from 'vitest';
import { createGuestSessionId } from './guestSession';

describe('guest cart session identifiers', () => {
  it('uses the browser UUID generator when available', () => {
    const getRandomValues = vi.fn((values: Uint8Array) => values);
    const sessionId = createGuestSessionId({
      randomUUID: () => 'browser-generated-uuid',
      getRandomValues,
    });

    expect(sessionId).toBe('browser-generated-uuid');
    expect(getRandomValues).not.toHaveBeenCalled();
  });

  it('uses 128 bits from the cryptographic random generator as a fallback', () => {
    const getRandomValues = vi.fn((values: Uint8Array) => {
      values.fill(0xab);
      return values;
    });
    const sessionId = createGuestSessionId({ getRandomValues });

    expect(sessionId).toBe(`guest-${'ab'.repeat(16)}`);
    expect(getRandomValues).toHaveBeenCalledOnce();
    expect(getRandomValues.mock.calls[0][0]).toHaveLength(16);
  });
});
