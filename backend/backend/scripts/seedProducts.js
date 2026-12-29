"use strict";

const mongoose = require("mongoose");
const dotenv = require("dotenv");
dotenv.config();

const MONGODB_USERNAME = process.env.MONGODB_USERNAME;
const MONGODB_PASSWORD = process.env.MONGODB_PASSWORD;
const configuredDbName = (process.env.MONGODB_DBNAME || process.env.MONGODB_DB_NAME || "uomo_ecommerce").trim();
const MONGODB_DB_NAME = configuredDbName === "uomo_ecommerce" ? configuredDbName : "uomo_ecommerce";

if (!MONGODB_USERNAME || !MONGODB_PASSWORD) {
  console.error("MONGODB_USERNAME or MONGODB_PASSWORD not set in environment.");
  process.exit(1);
}

const MONGODB_URI = `mongodb+srv://${MONGODB_USERNAME}:${MONGODB_PASSWORD}@cluster0.nzekssh.mongodb.net`;

const Product = require("../models/productSchema.js").default || require("../models/productSchema.js");
const Category = require("../models/categorySchema.js").default || require("../models/categorySchema.js");
const User = require("../models/userSchema.js").default || require("../models/userSchema.js");

const CATEGORIES_TO_FETCH = [
  "mens-shirts",
  "mens-shoes",
  "mens-watches",
  "womens-dresses",
  "womens-bags",
  "sunglasses",
  "tops",
];

async function fetchProducts(category) {
  const res = await fetch(`https://dummyjson.com/products/category/${category}`);
  const data = await res.json();
  return data.products || [];
}

async function run() {
  await mongoose.connect(MONGODB_URI, {
    dbName: MONGODB_DB_NAME,
  });

  if (mongoose.connection.name !== "uomo_ecommerce") {
    console.error(`Connected to ${mongoose.connection.name}, expected "uomo_ecommerce". ABORTing.`);
    mongoose.connection.close();
    process.exit(1);
  }

  console.log(`Connected to database: ${mongoose.connection.name}`);

  // Fetch and create/reuse categories (idempotent)
  const categoryMap = {};
  for (const catSlug of CATEGORIES_TO_FETCH) {
    const res = await fetch(`https://dummyjson.com/products/category/${catSlug}`);
    const data = await res.json();
    let categoryObj = data.category || { name: catSlug.replace(/-/g, " ").replace(/\b\w/g, l => l.toUpperCase()) };
    if (typeof categoryObj === "string") categoryObj = { name: categoryObj };

    // Try by slug first, then by name
    let existing = await Category.findOne({ slug: catSlug });
    if (!existing) {
      existing = await Category.findOne({ name: categoryObj.name || catSlug });
    }
    if (existing) {
      categoryMap[catSlug] = existing._id;
      console.log("   Category already exists: " + existing.name + " (" + existing._id + ")");
    } else {
      const newCat = new Category({
        name: categoryObj.name || catSlug.replace(/-/g, " ").replace(/\b\w/g, l => l.toUpperCase()),
        slug: catSlug,
        status: "active",
      });
      await newCat.save();
      categoryMap[catSlug] = newCat._id;
      console.log("   Created category: " + newCat.name + " (" + newCat._id + ")");
    }
  }

  // Collect all products across categories
  let allProducts = [];
  for (const catSlug of CATEGORIES_TO_FETCH) {
    const products = await fetchProducts(catSlug);
    allProducts = allProducts.concat(products);
  }

  // Deduplicate: first by slug, then by sku, keeping first occurrence
  const seenSlugs = new Set();
  const seenskus = new Set();
  const uniqueProducts = [];
  for (const p of allProducts) {
    if (!seenSlugs.has(p.slug)) {
      seenSlugs.add(p.slug);
      if (!seenskus.has(p.sku)) {
        seenskus.add(p.sku);
        uniqueProducts.push(p);
      }
    }
  }

  // Trim to ~16 products
  const productsToInsert = uniqueProducts.slice(0, 16);

  // Find an existing admin/user for owner field if needed
  let adminUser = await User.findOne({ role: "admin" });
  if (!adminUser) {
    console.log("No admin user found in DB. Products will be inserted without owner ObjectId (schema allows optional).");
    adminUser = null;
  }

  const lowStockItems = [];
  let insertedCount = 0;

  for (const p of productsToInsert) {
    // Check idempotency: skip if slug or sku already exists
    const existingBySlug = await Product.findOne({ slug: p.slug });
    const existingBySku = await Product.findOne({ sku: p.sku });
    if (existingBySlug || existingBySku) {
      console.log("   Skipping (already exists): slug=" + p.slug + ", sku=" + p.sku);
      continue;
    }

    // Build image arrays - ensure URLs start with https://
    let imageArray = [];
    if (p.images && Array.isArray(p.images)) {
      imageArray = p.images
        .filter(img => img.startsWith("https://"))
        .map(url => ({ url }));
    }
    if (imageArray.length === 0 && p.thumbnail && p.thumbnail.startsWith("https://")) {
      imageArray = [{ url: p.thumbnail }];
    }

    // Assign low stock: mark 3 items with stock 2-4
    const productPrice = p.price || 50 + Math.floor(Math.random() * 150);
    const stock = (lowStockItems.length < 3 ? 2 + Math.floor(Math.random() * 3) : 5 + Math.floor(Math.random() * 10));

    const hasDiscount = Math.random() > 0.7;

    const productData = {
      title: p.title,
      brand: p.brand || "",
      description: p.description || "",
      shortDescription: p.shortDescription || p.title,
      sku: p.sku || `SKU-${Math.floor(Math.random() * 9000) + 1000}`,
      slug: p.slug || p.title.toLowerCase().replace(/[^\w]+/g, "-").replace(/^-|-$/g, ""),
      price: productPrice,
      images: imageArray.length > 0 ? imageArray : [{ url: "https://dummyjson.com/image/product/" + Math.floor(Math.random() * 100) + ".jpg", isMain: true }],
      discountPrice: hasDiscount ? Math.floor(productPrice * 0.2 * 100) / 100 : 0,
      discountType: hasDiscount ? "percent" : undefined,
      discountDate: hasDiscount ? new Date(Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000) : undefined,
      sizes: p.sizes || ["S", "M", "L", "XL"],
      colors: p.colors || ["Black", "White", "Blue"],
      tags: p.tags || [],
      stock: stock,
      rating: p.rating || 0,
      numReviews: p.numReviews || 0,
      status: p.status || "pending",
      category: categoryMap[p.category] || categoryMap["mens-shirts"],
      subCategory: p.subCategory || undefined,
    };

    if (adminUser) {
      productData.owner = adminUser._id;
    }

    const product = new Product(productData);
    await product.save();
    insertedCount++;

    if (stock >= 2 && stock <= 4) {
      lowStockItems.push({ title: p.title, stock });
    }

    console.log(`   Inserted: ${p.title} (stock=${stock}, sku=${product.sku})`);
  }

  console.log(`\n=== SEED SUMMARY ===`);
  console.log(`Database: ${mongoose.connection.name}`);
  console.log(`Categories created/reused: ${Object.keys(categoryMap).length}`);
  console.log(`Products inserted: ${insertedCount}`);
  console.log(`Low-stock items (stock 2-4): ${lowStockItems.length}`);
  console.log(`Low-stock titles: ${lowStockItems.map(x => x.title).join(", ")}`);

  mongoose.connection.close();
  console.log("Connection closed.");
}

run().catch(err => {
  console.error("Seed failed:", err.message);
  mongoose.connection.close();
  process.exit(1);
});