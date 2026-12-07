import type { APIRequestContext } from '@playwright/test';

/** Get a CSRF token and retain its matching cookie in this API context. */
export async function csrfHeaders(api: APIRequestContext): Promise<Record<string, string>> {
  const response = await api.get('/api/v1/auth/csrf-token');
  if (!response.ok()) {
    throw new Error(`Could not get a CSRF token: HTTP ${response.status()} ${await response.text()}`);
  }
  const body = await response.json() as { data?: { csrfToken?: string } };
  if (!body.data?.csrfToken) throw new Error('CSRF token response did not include a token');
  return { 'X-CSRF-Token': body.data.csrfToken };
}
