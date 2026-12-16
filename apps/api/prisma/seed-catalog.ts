import 'dotenv/config';
import { PrismaClient, ProductStatus } from '@prisma/client';

const prisma = new PrismaClient();

const categories = [
  { name: 'Electronics', slug: 'electronics', description: 'Phones, computers, and everyday tech.', image: 'https://images.unsplash.com/photo-1498049794561-7780e7231661?w=1200&auto=format&fit=crop&q=85' },
  { name: 'Clothing', slug: 'clothing', description: 'Everyday apparel and wardrobe essentials.', image: 'https://images.unsplash.com/photo-1483985988355-763728e1935b?w=1200&auto=format&fit=crop&q=85' },
  { name: 'Home & Garden', slug: 'home-garden', description: 'Useful upgrades for every room.', image: 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=1200&auto=format&fit=crop&q=85' },
  { name: 'Sports & Outdoors', slug: 'sports-outdoors', description: 'Gear for training, travel, and weekends.', image: 'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?w=1200&auto=format&fit=crop&q=85' },
  { name: 'Books', slug: 'books', description: 'Popular reads and thoughtful gifts.', image: 'https://images.unsplash.com/photo-1507842217343-583bb7270b66?w=1200&auto=format&fit=crop&q=85' },
  { name: 'Beauty', slug: 'beauty', description: 'Skincare, makeup, and self-care essentials.', image: 'https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=1200&auto=format&fit=crop&q=85' },
];

const imageSets: Record<string, string[]> = {
  electronics: ['photo-1592750475338-74b7b21085ab','photo-1517336714731-489689fd1ca8','photo-1505740420928-5e560c06d30e','photo-1598327105666-5b89351aff97','photo-1546868871-7041f2a55e12','photo-1523275335684-37898b6baf30','photo-1526738549149-8e07eca6c147','photo-1590658268037-6bf12165a8df','photo-1583394838336-acd977736f90','photo-1511707171634-5f897ff02aa9'],
  clothing: ['photo-1521572163474-6864f9cf17ab','photo-1542272604-787c3835535d','photo-1483985988355-763728e1935b','photo-1529139574466-a303027c1d8b','photo-1551488831-00ddcb6c6bd3','photo-1434389677669-e08b4cac3105','photo-1598033129183-c4f50c736f10','photo-1576566588028-4147f3842f27','photo-1551028719-00167b16eac5','photo-1544441893-675973e31985'],
  'home-garden': ['photo-1495474472287-4d71bcdd2085','photo-1507473885765-e6ed057f782c','photo-1616486338812-3dadae4b4ace','photo-1556911220-bff31c812dba','photo-1586023492125-27b2c045efd7','photo-1494438639946-1ebd1d20bf85','photo-1600210492486-724fe5c67fb0','photo-1618221195710-dd6b41faaea6','photo-1555041469-a586c61ea9bc','photo-1600585154340-be6161a56a0c'],
  'sports-outdoors': ['photo-1601925260368-ae2f83cf8b7f','photo-1542291026-7eec264c27ff','photo-1461896836934-ffe607ba8211','photo-1538805060514-97d9cc17730c','photo-1517836357463-d25dfeac3438','photo-1518611012118-696072aa579a','photo-1571019613454-1cb2f99b2d8b','photo-1546483875-ad9014c88eba','photo-1530549387789-4c1017266635','photo-1552674605-db6ffd4facb5'],
  books: ['photo-1544947950-fa07a98d237f','photo-1512820790803-83ca734da794','photo-1507842217343-583bb7270b66','photo-1519682337058-a94d519337bc','photo-1543002588-bfa74002ed7e','photo-1516979187457-637abb4f9353','photo-1511108529469-5e98a4e5b34e','photo-1517842645767-c639042777db','photo-1507842217343-583bb7270b66','photo-1544947950-fa07a98d237f'],
  beauty: ['photo-1608248543803-ba4f8c70ae0b','photo-1596462502278-27bfdc403348','photo-1556229010-6c3f2c9ca5f8','photo-1601049541289-9b1b7bbbfe19','photo-1571781926291-c477ebfd024b','photo-1608571423902-eed4a5ad8108','photo-1598440947619-2c35fc9aa908','photo-1611930022073-b7a4ba5fcccd','photo-1596755389378-c31d21fd1273','photo-1612817288484-6f916006741a'],
};

const nameSets: Record<string, string[]> = {
  electronics: ['Wireless Earbuds','Smart Watch','Bluetooth Speaker','Tablet','Gaming Headset','Portable Charger','4K Monitor','Mechanical Keyboard','Wireless Mouse','Smart Home Hub'],
  clothing: ['Classic Cotton Tee','Slim Denim Jeans','Casual Hoodie','Linen Shirt','Everyday Sneakers','Lightweight Jacket','Knit Sweater','Relaxed Chinos','Summer Dress','Canvas Backpack'],
  'home-garden': ['Ceramic Coffee Set','Modern Table Lamp','Cotton Throw Blanket','Indoor Planter','Storage Basket Set','Wall Art Print','Dining Chair','Kitchen Organizer','Scented Candle Set','Garden Tool Kit'],
  'sports-outdoors': ['Performance Yoga Mat','Trail Running Shoes','Insulated Water Bottle','Resistance Bands','Training Gloves','Camping Lantern','Hiking Backpack','Jump Rope','Foam Roller','Cycling Helmet'],
  books: ['The Creative Habit','A Garden for Everyone','Everyday Cooking','The Long Way Home','Mindful Minutes','The Hidden Library','Small Things Bright','A Better Tomorrow','Stories by the Sea','The Quiet Adventure'],
  beauty: ['Daily Skincare Set','Hydrating Face Serum','Gentle Cleanser','Mineral Sunscreen','Nourishing Hair Oil','Matte Lip Color','Overnight Moisturizer','Vitamin C Cream','Body Care Collection','Soft Glow Palette'],
};

// Keep generated catalog photos aligned with the product type in nameSets.
// Suffix variants (2, 3, ...) intentionally reuse their base product's image.
const productImagesByName: Record<string, string> = {
  'Wireless Earbuds': 'photo-1640901821270-6e9c47fbdc07',
  'Smart Watch': 'photo-1624096104992-9b4fa3a279dd',
  'Bluetooth Speaker': 'photo-1589003077984-894e133dabab',
  'Tablet': 'photo-1598327105666-5b89351aff97',
  'Gaming Headset': 'photo-1583394838336-acd977736f90',
  'Portable Charger': 'photo-1564286027156-9ad736dfbbbb',
  '4K Monitor': 'photo-1526738549149-8e07eca6c147',
  'Mechanical Keyboard': 'photo-1520092352425-9699926a9b0b',
  'Wireless Mouse': 'photo-1707592691247-5c3a1c7ba0e3',
  'Smart Home Hub': 'photo-1589003077984-894e133dabab',
  'Classic Cotton Tee': 'photo-1521572163474-6864f9cf17ab',
  'Slim Denim Jeans': 'photo-1542272604-787c3835535d',
  'Casual Hoodie': 'photo-1556821840-3a63f95609a7',
  'Linen Shirt': 'photo-1598033129183-c4f50c736f10',
  'Everyday Sneakers': 'photo-1542291026-7eec264c27ff',
  'Lightweight Jacket': 'photo-1551028719-00167b16eac5',
  'Knit Sweater': 'photo-1576566588028-4147f3842f27',
  'Relaxed Chinos': 'photo-1473966968600-fa801b869a1a',
  'Summer Dress': 'photo-1595777457583-95e059d581b8',
  'Canvas Backpack': 'photo-1553062407-98eeb64c6a62',
  'Ceramic Coffee Set': 'photo-1495474472287-4d71bcdd2085',
  'Modern Table Lamp': 'photo-1507473885765-e6ed057f782c',
  'Cotton Throw Blanket': 'photo-1600369671236-e74521d4b6ad',
  'Indoor Planter': 'photo-1485955900006-10f4d324d411',
  'Storage Basket Set': 'photo-1595428774223-ef52624120d2',
  'Wall Art Print': 'photo-1579783902614-a3fb3927b6a5',
  'Dining Chair': 'photo-1503602642458-232111445657',
  'Kitchen Organizer': 'photo-1556911220-bff31c812dba',
  'Scented Candle Set': 'photo-1603006905003-be475563bc59',
  'Garden Tool Kit': 'photo-1416879595882-3373a0480b5b',
  'Performance Yoga Mat': 'photo-1601925260368-ae2f83cf8b7f',
  'Trail Running Shoes': 'photo-1542291026-7eec264c27ff',
  'Insulated Water Bottle': 'photo-1602143407151-7111542de6e8',
  'Resistance Bands': 'photo-1518611012118-696072aa579a',
  'Training Gloves': 'photo-1583473848882-f9a5bc7fd2ee',
  'Camping Lantern': 'photo-1504851149312-7a075b496cc7',
  'Hiking Backpack': 'photo-1553062407-98eeb64c6a62',
  'Jump Rope': 'photo-1599058917212-d750089bc07',
  'Foam Roller': 'photo-1518611012118-696072aa579a',
  'Cycling Helmet': 'photo-1695808403966-ac780a4c2901',
  'The Creative Habit': 'photo-1544947950-fa07a98d237f',
  'A Garden for Everyone': 'photo-1512820790803-83ca734da794',
  'Everyday Cooking': 'photo-1543002588-bfa74002ed7e',
  'The Long Way Home': 'photo-1519682337058-a94d519337bc',
  'Mindful Minutes': 'photo-1517842645767-c639042777db',
  'The Hidden Library': 'photo-1516979187457-637abb4f9353',
  'Small Things Bright': 'photo-1511108529469-5e98a4e5b34e',
  'A Better Tomorrow': 'photo-1544947950-fa07a98d237f',
  'Stories by the Sea': 'photo-1507842217343-583bb7270b66',
  'The Quiet Adventure': 'photo-1544947950-fa07a98d237f',
  'Daily Skincare Set': 'photo-1608248543803-ba4f8c70ae0b',
  'Hydrating Face Serum': 'photo-1601049541289-9b1b7bbbfe19',
  'Gentle Cleanser': 'photo-1556229010-6c3f2c9ca5f8',
  'Mineral Sunscreen': 'photo-1612817288484-6f916006741a',
  'Nourishing Hair Oil': 'photo-1608571423902-eed4a5ad8108',
  'Matte Lip Color': 'photo-1596462502278-27bfdc403348',
  'Overnight Moisturizer': 'photo-1571781926291-c477ebfd024b',
  'Vitamin C Cream': 'photo-1611930022073-b7a4ba5fcccd',
  'Body Care Collection': 'photo-1598440947619-2c35fc9aa908',
  'Soft Glow Palette': 'photo-1596462502278-27bfdc403348',
};

const catalogImageUrl = (photoId: string, width = 900) =>
  `https://images.unsplash.com/${photoId}?w=${width}&auto=format&fit=crop&q=80`;

type CatalogItem = { sku: string; name: string; slug: string; category: string; price: number; image: string };

const catalog: CatalogItem[] = [
  { sku: 'DEMO-PHN-001', name: 'Everyday Smartphone', slug: 'everyday-smartphone', category: 'electronics', price: 699, image: 'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?w=1200&auto=format&fit=crop&q=85' },
  { sku: 'DEMO-LAP-001', name: 'Lightweight Laptop', slug: 'lightweight-laptop', category: 'electronics', price: 1099, image: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=1200&auto=format&fit=crop&q=85' },
  { sku: 'DEMO-CLT-001', name: 'Classic Cotton T-Shirt', slug: 'classic-cotton-t-shirt', category: 'clothing', price: 29, image: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=1200&auto=format&fit=crop&q=85' },
  { sku: 'DEMO-CLT-002', name: 'Everyday Denim Jeans', slug: 'everyday-denim-jeans', category: 'clothing', price: 68, image: 'https://images.unsplash.com/photo-1542272604-787c3835535d?w=1200&auto=format&fit=crop&q=85' },
  { sku: 'DEMO-HOM-001', name: 'Pour-Over Coffee Maker', slug: 'pour-over-coffee-maker', category: 'home-garden', price: 48, image: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=1200&auto=format&fit=crop&q=85' },
  { sku: 'DEMO-HOM-002', name: 'Modern Table Lamp', slug: 'modern-table-lamp', category: 'home-garden', price: 84, image: 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=1200&auto=format&fit=crop&q=85' },
  { sku: 'DEMO-SPT-001', name: 'Premium Yoga Mat', slug: 'premium-yoga-mat', category: 'sports-outdoors', price: 42, image: 'https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?w=1200&auto=format&fit=crop&q=85' },
  { sku: 'DEMO-SPT-002', name: 'Trail Running Shoes', slug: 'trail-running-shoes', category: 'sports-outdoors', price: 94, image: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=1200&auto=format&fit=crop&q=85' },
  { sku: 'DEMO-BOK-001', name: 'The Reading List', slug: 'the-reading-list', category: 'books', price: 19, image: 'https://images.unsplash.com/photo-1544947950-fa07a98d237f?w=1200&auto=format&fit=crop&q=85' },
  { sku: 'DEMO-BOK-002', name: 'The Art of Slow Living', slug: 'the-art-of-slow-living', category: 'books', price: 24, image: 'https://images.unsplash.com/photo-1512820790803-83ca734da794?w=1200&auto=format&fit=crop&q=85' },
  { sku: 'DEMO-BTY-001', name: 'Daily Skincare Set', slug: 'daily-skincare-set', category: 'beauty', price: 36, image: 'https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?w=1200&auto=format&fit=crop&q=85' },
  { sku: 'DEMO-BTY-002', name: 'Essential Makeup Kit', slug: 'essential-makeup-kit', category: 'beauty', price: 52, image: 'https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=1200&auto=format&fit=crop&q=85' },
];

function requireSafeCatalogSeedConfiguration() {
  const environment = process.env.NODE_ENV;
  if (environment !== 'development' && environment !== 'test') {
    throw new Error('The sample catalog seed is allowed only in development or test environments.');
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL must point to an approved local catalog database.');
  const database = new URL(databaseUrl);
  const localHosts = ['localhost', '127.0.0.1', '::1'];
  const expectedDatabase = environment === 'test' ? '/ecommerce_e2e_test' : '/ecommerce';
  if (database.protocol !== 'mysql:' || !localHosts.includes(database.hostname) || database.pathname !== expectedDatabase) {
    throw new Error(`Refusing sample catalog seed: DATABASE_URL must point to the local ${expectedDatabase.slice(1)} database.`);
  }
}

async function main() {
  requireSafeCatalogSeedConfiguration();
  // Repair the previously truncated Unsplash ID already present in local catalog rows.
  await prisma.productImage.updateMany({
    where: { url: { contains: 'photo-1455390582262-044c0000' } },
    data: { url: 'https://images.unsplash.com/photo-1544947950-fa07a98d237f?w=900&auto=format&fit=crop&q=80' },
  });
  await prisma.productImage.updateMany({
    where: { url: { contains: 'photo-1541961017774-22349e4a1262' } },
    data: { url: 'https://images.unsplash.com/photo-1507842217343-583bb7270b66?w=900&auto=format&fit=crop&q=80' },
  });
  const categoryIds = new Map<string, string>();

  for (const category of categories) {
    const saved = await prisma.category.upsert({
      where: { slug: category.slug },
      update: { image: category.image, isActive: true },
      create: category,
    });
    categoryIds.set(category.slug, saved.id);
  }

  const expandedCatalog = [...catalog];
  for (const category of categories) {
    const names = nameSets[category.slug];
    const images = imageSets[category.slug];
    for (let index = 1; index <= 30; index++) {
      const name = names[(index - 1) % names.length];
      const variant = index > names.length ? ` ${Math.ceil(index / names.length)}` : '';
      const fullName = `${name}${variant}`;
      const slug = `${category.slug}-${fullName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
      expandedCatalog.push({
        sku: `SHOP-${category.slug.slice(0, 3).toUpperCase()}-${String(index).padStart(3, '0')}`,
        name: fullName,
        slug,
        category: category.slug,
        price: Math.round((12 + ((index * 17) % 180) + Number.EPSILON) * 100) / 100,
        image: catalogImageUrl(productImagesByName[name] ?? images[(index - 1) % images.length]),
      });
    }
  }

  for (const item of expandedCatalog) {
    const categoryId = categoryIds.get(item.category)!;
    const existing = await prisma.product.findUnique({ where: { sku: item.sku }, include: { images: true, inventory: true } });
    if (!existing) {
      await prisma.product.create({
        data: {
          sku: item.sku,
          name: item.name,
          slug: item.slug,
          shortDescription: item.name,
          description: `${item.name}, selected for the ${item.category.replace('-', ' ')} collection. A quality everyday product picked for great value and dependable use.`,
          price: item.price,
          categoryId,
          status: ProductStatus.ACTIVE,
          isFeatured: catalog.some(featured => featured.sku === item.sku),
          tags: [item.category, item.name.toLowerCase()],
          inventory: { create: { quantity: 25, trackQuantity: true } },
          images: { create: [{ url: item.image, altText: item.name, sortOrder: 0, isPrimary: true }] },
        },
      });
      continue;
    }

    // Refresh only the primary photo owned by this seeded catalog row.
    // Admin-uploaded or otherwise customized product images remain untouched.
    if (existing.images.some(image => image.isPrimary && image.altText === item.name)) {
      await prisma.productImage.updateMany({
        where: { productId: existing.id, isPrimary: true, altText: item.name },
        data: { url: item.image },
      });
    }

    if (existing.images.length === 0) {
      await prisma.productImage.create({ data: { productId: existing.id, url: item.image, altText: item.name, sortOrder: 0, isPrimary: true } });
    }
    if (!existing.inventory) {
      await prisma.inventory.create({ data: { productId: existing.id, quantity: 25 } });
    }
    if (!existing.description?.trim() || !existing.shortDescription?.trim() || existing.categoryId !== categoryId) {
      await prisma.product.update({
        where: { id: existing.id },
        data: {
          categoryId,
          shortDescription: existing.shortDescription?.trim() || item.name,
          description: existing.description?.trim() || `${item.name} is a carefully selected ${item.category.replace('-', ' ')} product. It is designed for dependable everyday use, with practical features, quality materials, and lasting value. Check the product details and care instructions before use.`,
        },
      });
    }
  }

  // Give any existing image-less products in these categories a relevant catalog image.
  for (const item of expandedCatalog) {
    const categoryId = categoryIds.get(item.category)!;
    const imageLess = await prisma.product.findMany({
      where: { categoryId, images: { none: {} } },
      select: { id: true, name: true },
    });
    for (const product of imageLess) {
      await prisma.productImage.create({
        data: { productId: product.id, url: item.image, altText: product.name, sortOrder: 0, isPrimary: true },
      });
    }
  }

  // Fill descriptions for any other legacy products that were already in the database.
  const undescribedProducts = await prisma.product.findMany({
    where: { OR: [{ description: null }, { description: '' }, { shortDescription: null }, { shortDescription: '' }] },
    include: { category: { select: { name: true, slug: true } } },
  });
  for (const product of undescribedProducts) {
    await prisma.product.update({
      where: { id: product.id },
      data: {
        shortDescription: product.shortDescription?.trim() || `${product.name} from our ${product.category.name} collection.`,
        description: product.description?.trim() || `${product.name} is part of our ${product.category.name} collection, selected for quality, practical everyday use, and dependable value. Explore its features, choose the option that suits your needs, and follow the care or use instructions supplied with the product.`,
      },
    });
  }

  const counts = await prisma.category.findMany({ where: { slug: { in: categories.map(category => category.slug) } }, select: { name: true, _count: { select: { products: true } } } });
  console.log(`Catalog setup complete: ${categories.length} categories.`, counts.map(category => `${category.name}: ${category._count.products} products`).join(', '));
}

main()
  .catch(error => {
    console.error('Catalog setup failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
