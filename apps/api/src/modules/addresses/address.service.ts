// Address Service

import { Address, AddressType, Prisma } from '@prisma/client';
import { prisma } from '@ecommerce/infrastructure';
import { logger } from '@ecommerce/infrastructure';
import { NotFoundError } from '@ecommerce/shared-types';

async function withSerializationRetry<T>(operation: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      const isSerializationConflict = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034';
      if (!isSerializationConflict || attempt >= 2) throw error;
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 20 * (attempt + 1));
      });
    }
  }
}

export const addressService = {
  // List user addresses
  async listAddresses(userId: string): Promise<Address[]> {
    return prisma.address.findMany({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
  },

  // Get address by ID
  async getAddress(userId: string, addressId: string): Promise<Address | null> {
    return prisma.address.findFirst({
      where: { id: addressId, userId },
    });
  },

  // Create address
  async createAddress(userId: string, data: {
    type: AddressType;
    firstName: string;
    lastName: string;
    company?: string;
    street: string;
    street2?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
    phone?: string;
    isDefault?: boolean;
  }): Promise<Address> {
    const address = await withSerializationRetry(() => prisma.$transaction(async (tx) => {
      if (data.isDefault) {
        await tx.address.updateMany({
          where: { userId, type: data.type, isDefault: true },
          data: { isDefault: false },
        });
      }
      return tx.address.create({ data: { userId, ...data } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }));

    logger.info('Address created', { userId, addressId: address.id });
    return address;
  },

  // Update address
  async updateAddress(userId: string, addressId: string, data: Partial<{
    type: AddressType;
    firstName: string;
    lastName: string;
    company?: string;
    street: string;
    street2?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
    phone?: string;
    isDefault?: boolean;
  }>): Promise<Address> {
    const updated = await withSerializationRetry(() => prisma.$transaction(async (tx) => {
      const address = await tx.address.findFirst({ where: { id: addressId, userId } });
      if (!address) throw new NotFoundError('Address', addressId);

      if (data.isDefault) {
        const targetType = data.type ?? address.type;
        await tx.address.updateMany({
          where: { userId, type: targetType, isDefault: true, id: { not: addressId } },
          data: { isDefault: false },
        });
      }
      return tx.address.update({ where: { id: addressId }, data });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }));

    logger.info('Address updated', { userId, addressId });
    return updated;
  },

  // Delete address (soft delete)
  async deleteAddress(userId: string, addressId: string): Promise<void> {
    const address = await prisma.address.findFirst({
      where: { id: addressId, userId,  },
    });

    if (!address) {
      throw new NotFoundError('Address', addressId);
    }

    // Orders store an immutable address snapshot and do not reference this row.
    await prisma.address.delete({ where: { id: addressId } });

    logger.info('Address deleted', { userId, addressId });
  },

  // Set default address
  async setDefault(userId: string, addressId: string): Promise<Address> {
    const updated = await withSerializationRetry(() => prisma.$transaction(async (tx) => {
      const address = await tx.address.findFirst({ where: { id: addressId, userId } });
      if (!address) throw new NotFoundError('Address', addressId);

      // Unset current default of same type
      await tx.address.updateMany({
        where: { userId, type: address.type, isDefault: true },
        data: { isDefault: false },
      });

      // Set new default
      return tx.address.update({
        where: { id: addressId },
        data: { isDefault: true },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }));

    logger.info('Default address set', { userId, addressId });
    return updated;
  },
};
