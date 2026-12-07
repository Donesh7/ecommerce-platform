type InventoryRecord = {
  quantity: number;
  reservedQuantity: number;
  trackQuantity: boolean;
  allowBackorder: boolean;
};

type PublicInventory = {
  availableQuantity: number;
  trackQuantity: boolean;
  allowBackorder: boolean;
};

type ProductWithInternalFields = {
  cost: unknown;
  inventory?: InventoryRecord | null;
};

type PublicProduct<T extends ProductWithInternalFields> = Omit<T, 'cost' | 'inventory'> & {
  inventory?: PublicInventory | null;
};

export function toPublicProduct<T extends ProductWithInternalFields>(product: T): PublicProduct<T> {
  const fields = { ...product } as Record<string, unknown>;
  delete fields.cost;
  const inventory = fields.inventory as InventoryRecord | null | undefined;
  if (inventory) {
    fields.inventory = {
      availableQuantity: Math.max(0, inventory.quantity - inventory.reservedQuantity),
      trackQuantity: inventory.trackQuantity,
      allowBackorder: inventory.allowBackorder,
    } satisfies PublicInventory;
  }
  return fields as PublicProduct<T>;
}

export function toPublicProductPage<
  TProduct extends ProductWithInternalFields,
  TPage extends { data: TProduct[] },
>(page: TPage): Omit<TPage, 'data'> & { data: Array<PublicProduct<TProduct>> } {
  return { ...page, data: page.data.map(toPublicProduct) };
}
