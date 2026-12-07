import { expect, request, test } from '@playwright/test';
import { performance } from 'node:perf_hooks';

const apiOrigin = 'http://127.0.0.1:3001';

function percentile(samples: number[], fraction: number): number {
  const sorted = [...samples].sort((left, right) => left - right);
  return Number(sorted[Math.ceil(fraction * sorted.length) - 1].toFixed(1));
}

test('live API: indexed catalog search handles a bounded concurrent burst', async () => {
  const api = await request.newContext({ baseURL: apiOrigin, timeout: 10_000 });
  const requestCount = 64;
  const concurrency = 8;
  const durations: number[] = [];
  let nextRequest = 0;

  try {
    for (const path of ['/health', '/health/ready', '/health/live']) {
      const health = await api.get(path);
      expect(health.status(), `${path}: ${await health.text()}`).toBe(200);
    }

    const routeIndex = await api.get('/api/v1');
    expect(routeIndex.status(), await routeIndex.text()).toBe(200);
    const routeIndexPayload = await routeIndex.json();
    expect(routeIndexPayload.data.routes).toMatchObject({
      auth: '/auth',
      products: '/products',
      categories: '/categories',
      orders: '/orders',
      payments: '/payments',
    });

    for (const path of ['/api/v1/products?page=1&limit=10', '/api/v1/categories']) {
      const endpoint = await api.get(path);
      const payload = await endpoint.json();
      expect(endpoint.status(), `${path}: ${JSON.stringify(payload)}`).toBe(200);
      expect(payload.success).toBe(true);
    }

    await Promise.all(Array.from({ length: concurrency }, async () => {
      while (nextRequest < requestCount) {
        nextRequest += 1;
        const startedAt = performance.now();
        const response = await api.get('/api/v1/products/search/q', {
          params: { q: 'Wireless', page: 1, limit: 20 },
        });
        const elapsed = performance.now() - startedAt;
        const payload = await response.json();

        expect(response.status(), JSON.stringify(payload)).toBe(200);
        expect(payload.success).toBe(true);
        expect(payload.data.data.length).toBeGreaterThan(0);
        durations.push(elapsed);
      }
    }));

    console.info(JSON.stringify({
      scenario: 'catalog-search',
      requests: requestCount,
      concurrency,
      p50Ms: percentile(durations, 0.5),
      p95Ms: percentile(durations, 0.95),
      maxMs: Number(Math.max(...durations).toFixed(1)),
    }));
  } finally {
    await api.dispose();
  }
});
