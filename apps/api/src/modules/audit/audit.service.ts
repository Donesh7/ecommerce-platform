import { Prisma } from '@prisma/client';
import { prisma } from '@ecommerce/infrastructure';

export const auditService = {
  async list(params: { page: number; limit: number; action?: string; entity?: string; from?: Date; to?: Date }) {
    const where: Prisma.AuditLogWhereInput = {};
    if (params.action) where.action = { contains: params.action };
    if (params.entity) where.entity = params.entity;
    if (params.from || params.to) {
      where.createdAt = {};
      if (params.from) where.createdAt.gte = params.from;
      if (params.to) where.createdAt.lte = params.to;
    }
    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: { user: { select: { id: true, email: true, firstName: true, lastName: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (params.page - 1) * params.limit,
        take: params.limit,
      }),
      prisma.auditLog.count({ where }),
    ]);
    return {
      data: logs,
      meta: {
        total,
        page: params.page,
        limit: params.limit,
        totalPages: Math.ceil(total / params.limit),
        hasNext: params.page < Math.ceil(total / params.limit),
        hasPrev: params.page > 1,
      },
    };
  },
};
