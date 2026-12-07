import { afterEach, describe, expect, it, vi } from 'vitest';

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    order: {
      aggregate: vi.fn(),
      count: vi.fn(),
      findMany: vi.fn(),
    },
    user: { count: vi.fn() },
    product: { count: vi.fn() },
    orderItem: { groupBy: vi.fn() },
    $queryRaw: vi.fn(),
  },
}));

vi.mock('@ecommerce/infrastructure', () => ({ prisma: prismaMock }));

import { analyticsService } from '../../src/modules/analytics/analytics.service';

describe('analytics daily sales window', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('returns the requested UTC calendar days through the report end date', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-06T14:04:00.000Z'));

    prismaMock.order.aggregate.mockResolvedValue({ _sum: { total: null } });
    prismaMock.order.count.mockResolvedValue(0);
    prismaMock.user.count.mockResolvedValue(0);
    prismaMock.product.count.mockResolvedValue(0);
    prismaMock.order.findMany.mockResolvedValue([]);
    prismaMock.$queryRaw.mockResolvedValue([]);
    prismaMock.orderItem.groupBy.mockResolvedValue([]);

    const result = await analyticsService.overview(7);
    const dates = result.dailySales.map(({ date }) => date);

    expect(result.from.toISOString()).toBe('2026-11-30T00:00:00.000Z');
    expect(result.to.toISOString()).toBe('2026-12-06T14:04:00.000Z');
    expect(dates).toEqual([
      '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03',
      '2026-12-04', '2026-12-05', '2026-12-06',
    ]);
  });
});
