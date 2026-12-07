import { describe, expect, it } from 'vitest';
import { readApiResponse } from './apiResponse';

describe('readApiResponse', () => {
  it('returns a parsed JSON API response', async () => {
    const response = new Response(JSON.stringify({ success: true, data: { user: { id: 'user-1' } } }), { status: 200 });
    await expect(readApiResponse(response)).resolves.toEqual({ success: true, data: { user: { id: 'user-1' } } });
  });

  it('returns a useful message for an empty server error response', async () => {
    const response = new Response('', { status: 502 });
    await expect(readApiResponse(response)).resolves.toMatchObject({
      success: false,
      error: { message: 'The server is unavailable (HTTP 502). Please try again shortly.' },
    });
  });

  it('returns a useful message for a non-JSON server error page', async () => {
    const response = new Response('<html>upstream unavailable</html>', { status: 503 });
    await expect(readApiResponse(response)).resolves.toMatchObject({
      success: false,
      error: { message: 'The server is unavailable (HTTP 503). Please try again shortly.' },
    });
  });

  it('rejects malformed successful responses with a readable error', async () => {
    const response = new Response('{', { status: 200 });
    await expect(readApiResponse(response)).resolves.toMatchObject({
      success: false,
      error: { message: 'The server returned an invalid response. Please try again.' },
    });
  });
});
