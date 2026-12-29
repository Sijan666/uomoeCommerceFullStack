import mongoose from 'mongoose';
import dotenv from 'dotenv';
import bcrypt from 'bcrypt';
dotenv.config();

if (!process.env.SEED_ADMIN_PASSWORD) {
  console.error('[ERROR] SEED_ADMIN_PASSWORD is required to seed the admin account.');
  process.exit(1);
}

// --- 1️⃣  MongoDB connection – exact same URI as backend/config/mongoDb ---
const username = process.env.MONGODB_USERNAME;
const password = process.env.MONGODB_PASSWORD;
const configuredDbName = (process.env.MONGODB_DBNAME || process.env.MONGODB_DB_NAME || 'uomo_ecommerce').trim();
const dbName    = configuredDbName === 'uomo_ecommerce' ? configuredDbName : 'uomo_ecommerce';
const uri = `mongodb+srv://${username}:${password}@cluster0.nzekssh.mongodb.net/${dbName}?appName=Cluster0`;

// --- Connect FIRST, before any model queries ---
await mongoose.connect(uri, { dbName });
console.log('[SEED] Connected to MongoDB database:', mongoose.connection.name);

// --- 2️⃣  Register every model (so mongoose.models.* is available) ---
const userMod   = await import('./models/userSchema.js');
mongoose.models.User   = userMod.default;
const categoryMod = await import('./models/categorySchema.js');
mongoose.models.Category = categoryMod.default;
const subCategoryMod = await import('./models/subCategorySchema.js');
mongoose.models.SubCategory = subCategoryMod.default;
const productMod   = await import('./models/productSchema.js');
mongoose.models.Product   = productMod.default;
const couponMod    = await import('./models/couponSchema.js');
mongoose.models.Coupon    = couponMod.default;
const storeSettingsMod = await import('./models/storeSettingsSchema.js');
mongoose.models.StoreSettings = storeSettingsMod.default;

// --- 3. Seed helpers (idempotent) ---
async function seedAdminVendorCustomer() {
  // Hash password using the same bcrypt salt rounds as auth registration
  const password = process.env.SEED_ADMIN_PASSWORD;
  const hashPassword = await bcrypt.hash(password, 10);

  // Remove any lingering old admin account
  await mongoose.models.User.deleteOne({ email: 'admin@uomo.com' });
  await mongoose.models.User.deleteOne({ email: 'majharulislamsijan.dev@gmail.com' });

  // Admin
  let admin = await mongoose.models.User.findOne({ email: 'majharulislamsijan.dev@gmail.com' });
  if (!admin) {
    admin = await mongoose.models.User.create({
      fullName: 'Admin User',
      email: 'majharulislamsijan.dev@gmail.com',
      password: hashPassword,
      terms: true,
      role: 'admin',
      isVerified: true,
    });
    console.log('[OK] Admin created: majharulislamsijan.dev@gmail.com');
  } else {
    console.log('[SKIP] Admin already exists, skipping.');
  }

  // Vendor
  let vendor = await mongoose.models.User.findOne({ email: 'vendor@uomo.com' });
  if (!vendor) {
    vendor = await mongoose.models.User.create({
      fullName: 'Vendor User',
      email: 'vendor@uomo.com',
      password: 'vendor123',
      terms: true,
      role: 'vendor',
      isVerified: true,
    });
    console.log('[OK] Vendor created: vendor@uomo.com / vendor123');
  } else {
    console.log('[SKIP] Vendor already exists, skipping.');
  }

  // Customer
  let customer = await mongoose.models.User.findOne({ email: 'customer@uomo.com' });
  if (!customer) {
    customer = await mongoose.models.User.create({
      fullName: 'Customer User',
      email: 'customer@uomo.com',
      password: 'customer123',
      terms: true,
      role: 'user',
      isVerified: true,
    });
    console.log('[OK] Customer created: customer@uomo.com / customer123');
  } else {
    console.log('[SKIP] Customer already exists, skipping.');
  }

  return { admin, vendor, customer };
}

async function seedCategoriesAndSubcategories() {
  const tech = await mongoose.models.Category.findOneAndUpdate(
    { name: 'Technical Wear' },
    { name: 'Technical Wear', description: 'High‑performance apparel' },
    { upsert: true, new: true }
  );
  const casual = await mongoose.models.Category.findOneAndUpdate(
    { name: 'Casual' },
    { name: 'Casual', description: 'Everyday wear' },
    { upsert: true, new: true }
  );
  const luxury = await mongoose.models.Category.findOneAndUpdate(
    { name: 'Luxury' },
    { name: 'Luxury', description: 'Premium fashion pieces' },
    { upsert: true, new: true }
  );

  const shirts = await mongoose.models.SubCategory.findOneAndUpdate(
    { name: 'Shirts', parentCategory: tech._id },
    { name: 'Shirts', parentCategory: tech._id },
    { upsert: true, new: true }
  );
  const pants = await mongoose.models.SubCategory.findOneAndUpdate(
    { name: 'Pants', parentCategory: tech._id },
    { name: 'Pants', parentCategory: tech._id },
    { upsert: true, new: true }
  );
  const dresses = await mongoose.models.SubCategory.findOneAndUpdate(
    { name: 'Dresses', parentCategory: luxury._id },
    { name: 'Dresses', parentCategory: luxury._id },
    { upsert: true, new: true }
  );
  const shoes = await mongoose.models.SubCategory.findOneAndUpdate(
    { name: 'Shoes', parentCategory: luxury._id },
    { name: 'Shoes', parentCategory: luxury._id },
    { upsert: true, new: true }
  );

  console.log('[OK] Categories & Subcategories seeded.');
  return { tech, casual, luxury, shirts, pants, dresses, shoes };
}

async function seedProducts({ admin, vendor, tech, casual, luxury, shirts, pants, dresses, shoes }) {
  // A few representative products with shortDescription, brand, price, stock, rating, numReviews, image URLs, and valid category/subCategory/owner ObjectIds.
  const products = [
    {
      title: 'Performance Running Shirt',
      shortDescription: 'Moisture‑wicking fabric for long‑distance runs.',
      brand: 'UOMO',
      price: 79.99,
      discountPercentage: 0,
      stock: 42,
      rating: 4.7,
      numReviews: 38,
      category: tech._id,
      subCategory: shirts._id,
      owner: vendor._id,
      thumbnail: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=400&h=400&fit=crop',
      description: 'Lightweight poly‑ester blend with reflective detailing.',
    },
    {
      title: 'Urban Chinos',
      shortDescription: 'Slim‑fit cargo pants with hidden pockets.',
      brand: 'UOMO',
      price: 125.0,
      discountPercentage: 10,
      stock: 27,
      rating: 4.3,
      numReviews: 22,
      category: tech._id,
      subCategory: pants._id,
      owner: vendor._id,
      thumbnail: 'https://images.unsplash.com/photo-1522011434533-5a51415fad55?w=400&h=400&fit=crop',
      description: 'Stretch twill, water‑resistant coating.',
    },
    {
      title: 'Signature Sneaker',
      shortDescription: 'Breathable mesh with responsive foam midsole.',
      brand: 'UOMO',
      price: 119.0,
      discountPercentage: 0,
      stock: 55,
      rating: 4.5,
      numReviews: 41,
      category: luxury._id,
      subCategory: shoes._id,
      owner: vendor._id,
      thumbnail: 'https://images.unsplash.com/photo-1628946731435-5a9541f5e8ad?w=400&h=400&fit=crop',
      description: 'Recycled rubber outsole, anti‑odour treated.',
    },
    {
      title: 'Leather Belt',
      shortDescription: 'Full‑grain, classic buckle, 35‑inch.',
      brand: 'UOMO',
      price: 75.0,
      discountPercentage: 0,
      stock: 55,
      rating: 4.6,
      numReviews: 12,
      category: luxury._id,
      subCategory: shoes._id,
      owner: vendor._id,
      thumbnail: 'https://images.unsplash.com/photo-1552664730d358ab918di.jpg',
      description: 'Hand‑stitched, age‑will patina.',
    },
  ];

  for (const pd of products) {
    const doc = await mongoose.models.Product.findOneAndUpdate(
      { title: pd.title },
      {
        $setOnInsert: { createdAt: new Date() },
        // ensure all required fields are populated
        title: pd.title,
        sku: `SKU-${pd.title.replace(/\s+/g, '-').toUpperCase()}`,
        slug: pd.title.toLowerCase().replace(/\s+/g, '-'),
        price: pd.price,
        brand: pd.brand,
        shortDescription: pd.shortDescription,
        description: pd.description,
        discountPercentage: pd.discountPercentage,
        discountPrice: pd.price * (pd.discountPercentage / 100),
        stock: pd.stock,
        rating: pd.rating,
        numReviews: pd.numReviews,
        status: 'approved',
        category: pd.category,
        subCategory: pd.subCategory,
        owner: pd.owner,
        images: [{ url: pd.thumbnail, isMain: true }],
      },
      { upsert: true, new: true }
    );
    // populate any remaining fields after the upsert
    doc.shortDescription = pd.shortDescription;
    doc.brand = pd.brand;
    doc.price = pd.price;
    doc.discountPercentage = pd.discountPercentage;
    doc.stock = pd.stock;
    doc.rating = pd.rating;
    doc.numReviews = pd.numReviews;
    doc.category = pd.category;
    doc.subCategory = pd.subCategory;
    doc.owner = pd.owner;
    doc.thumbnail = pd.thumbnail;
    doc.description = pd.description;
    doc.sku = `SKU-${pd.title.replace(/\s+/g, '-').toUpperCase()}`;
    doc.slug = pd.title.toLowerCase().replace(/\s+/g, '-');
    await doc.save();
  }
  console.log('[OK] Products seeded (upserted).');
}

async function seedCoupons(adminUser) {
  const now = new Date();
  const future = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000); // 90 days

  await mongoose.models.Coupon.findOneAndUpdate(
    { code: 'WELCOME10' },
    {
      code: 'WELCOME10',
      couponType: 'percent',
      couponAmount: 10,
      minimumAmount: 50,
      expiryDate: future,
      status: 'active',
      owner: adminUser._id,
    },
    { upsert: true, new: true }
  );
  await mongoose.models.Coupon.findOneAndUpdate(
    { code: 'FREESHIP' },
    {
      code: 'FREESHIP',
      couponType: 'fixed',
      couponAmount: 20,
      minimumAmount: 100,
      expiryDate: future,
      status: 'active',
      owner: adminUser._id,
    },
    { upsert: true, new: true }
  );
  await mongoose.models.Coupon.findOneAndUpdate(
    { code: 'SAVE20' },
    {
      code: 'SAVE20',
      couponType: 'percent',
      couponAmount: 20,
      minimumAmount: 150,
      expiryDate: future,
      status: 'active',
      owner: adminUser._id,
    },
    { upsert: true, new: true }
  );
  console.log('[OK] Coupons seeded (active, 90‑day expiry).');
}

async function seedStoreSettings() {
  await mongoose.models.StoreSettings.findOneAndUpdate(
    {},
    {
      storeName: 'UOMO Archive',
      supportEmail: 'concierge@uomo-archive.com',
      supportPhone: '+1 (212) 555‑0148',
      currency: 'USD',
      freeShippingThreshold: 150,
      taxRate: 8.25,
      maintenanceMode: false,
      announcementEnabled: true,
      announcementText: 'Complimentary express delivery on orders over $150.',
      flashSaleEnabled: false,
      flashSaleBadge: '',
      flashSaleTitle: '',
      flashSaleMessage: '',
      flashSaleEndsAt: null,
    },
    { upsert: true, new: true }
  );
  console.log('[OK] Default Store Settings seeded.');
}

// --- 4️⃣  Run all seed tasks sequentially ---
const { admin, vendor, customer } = await seedAdminVendorCustomer();
const { tech, casual, luxury, shirts, pants, dresses, shoes } = await seedCategoriesAndSubcategories();
await seedProducts({ admin, vendor, tech, casual, luxury, shirts, pants, dresses, shoes });
await seedCoupons(admin);
await seedStoreSettings();

console.log('\n[OK] Seed completed. Re‑running seed.mjs will not duplicate records.');

await mongoose.connection.close();
console.log('[SEED] Database connection closed.');
