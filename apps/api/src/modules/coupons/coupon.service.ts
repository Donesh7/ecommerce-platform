import { Prisma } from '@prisma/client';
import { prisma } from '@ecommerce/infrastructure';
import { NotFoundError } from '@ecommerce/shared-types';

const relationFields = [
  ['applicableCategories', 'couponCategory', 'categoryId'],
  ['applicableProducts', 'couponProduct', 'productId'],
  ['excludedCategories', 'couponExcludedCategory', 'categoryId'],
  ['excludedProducts', 'couponExcludedProduct', 'productId'],
] as const;

export const couponService = {
  async list(page: number, limit: number, search?: string) {
    const where: Prisma.CouponWhereInput = {
      deletedAt: null,
      ...(search ? { OR: [{ code: { contains: search.toUpperCase() } }, { description: { contains: search } }] } : {}),
    };
    const [coupons, total] = await Promise.all([
      prisma.coupon.findMany({ where, include: { _count: { select: { usages: true } } }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
      prisma.coupon.count({ where }),
    ]);
    return { data: coupons, meta: { total, page, limit, totalPages: Math.ceil(total / limit), hasNext: page < Math.ceil(total / limit), hasPrev: page > 1 } };
  },

  async create(input: any, actorId: string) {
    const fields = { ...input };
    for (const [field] of relationFields) delete fields[field];
    return prisma.$transaction(async (tx) => {
      const coupon = await tx.coupon.create({ data: { ...fields, code: fields.code.toUpperCase() } });
      for (const [field, model, foreignKey] of relationFields) {
        const values = input[field] as string[] | undefined;
        if (values?.length) {
          const delegate = tx[model] as any;
          await delegate.createMany({ data: [...new Set(values)].map((id) => ({ couponId: coupon.id, [foreignKey]: id })) });
        }
      }
      await tx.auditLog.create({ data: { userId: actorId, action: 'COUPON_CREATED', entity: 'Coupon', entityId: coupon.id, newValues: { code: coupon.code, type: coupon.type, value: Number(coupon.value) } } });
      return coupon;
    });
  },

  async update(id: string, input: any, actorId: string) {
    const existing = await prisma.coupon.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundError('Coupon', id);
    const fields = { ...input };
    for (const [field] of relationFields) delete fields[field];
    return prisma.$transaction(async (tx) => {
      const coupon = await tx.coupon.update({ where: { id }, data: { ...fields, ...(fields.code ? { code: fields.code.toUpperCase() } : {}) } });
      for (const [field, model, foreignKey] of relationFields) {
        if (input[field] !== undefined) {
          const delegate = tx[model] as any;
          await delegate.deleteMany({ where: { couponId: id } });
          const values = [...new Set(input[field] as string[])];
          if (values.length) await delegate.createMany({ data: values.map((relatedId) => ({ couponId: id, [foreignKey]: relatedId })) });
        }
      }
      await tx.auditLog.create({ data: { userId: actorId, action: 'COUPON_UPDATED', entity: 'Coupon', entityId: id, oldValues: { code: existing.code, isActive: existing.isActive }, newValues: { code: coupon.code, isActive: coupon.isActive } } });
      return coupon;
    });
  },

  async remove(id: string, actorId: string) {
    const existing = await prisma.coupon.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundError('Coupon', id);
    return prisma.$transaction(async (tx) => {
      const coupon = await tx.coupon.update({ where: { id }, data: { isActive: false, deletedAt: new Date() } });
      await tx.auditLog.create({ data: { userId: actorId, action: 'COUPON_DELETED', entity: 'Coupon', entityId: id, oldValues: { isActive: existing.isActive }, newValues: { isActive: false, deletedAt: coupon.deletedAt } } });
      return coupon;
    });
  },
};
