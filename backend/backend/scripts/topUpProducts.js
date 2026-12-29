"use strict";

const mongoose = require("mongoose");
const dotenv = require("dotenv");
dotenv.config();

const MONGODB_USERNAME = process.env.MONGODB_USERNAME;
const MONGODB_PASSWORD = process.env.MONGODB_PASSWORD;
const configuredDbName = (process.env.MONGODB_DBNAME || process.env.MONGODB_DB_NAME || "uomo_ecommerce").trim();
const MONGODB_DBNAME = configuredDbName === "uomo_ecommerce" ? configuredDbName : "uomo_ecommerce";

if (!MONGODB_USERNAME || !MONGODB_PASSWORD) {
  console.error("MONGODB_USERNAME or MONGODB_PASSWORD not set in environment");
  process.exit(1);
}

// built-in fetch available in Node 26, no require needed
const MONGODB_URI = `mongodb+srv://${MONGODB_USERNAME}:${MONGODB_PASSWORD}@cluster0.nzekssh.mongodb.net`;

const Product = require("../models/productSchema.js").default || require("../models/productSchema.js");
const Category = require("../models/categorySchema.js").default || require("../models/categorySchema.js");

function generateSlug(title) {
  return title.toLowerCase().replace(/[^\w]+/g, "-").replace(/^-|-$/g, "");
}

async function run() {
  await mongoose.connect(MONGODB_URI, { dbName: MONGODB_DBNAME });

  if (mongoose.connection.name !== "uomo_ecommerce") {
    console.error("Connected to " + mongoose.connection.name + ", expected 'uomo_ecommerce'. ABORTing.");
    mongoose.connection.close();
    process.exit(1);
  }

  console.log("Connected to database: " + mongoose.connection.name);

  // Get existing categories and products
  const existingCategories = await Category.find({}).lean();
  const existingProducts = await Product.find({}).lean();

  // Build maps by _id (slug not always populated in lean output)
  const categoryMap = {};
  existingCategories.forEach(c => { 
    categoryMap[c._id] = { id: c._id, name: c.name, productCount: 0, _id: c._id }; 
  });

  // Count current products per category
  existingProducts.forEach(p => {
    const catId = p.category;
    if (categoryMap[catId]) {
      categoryMap[catId].productCount++;
    }
  });

  // Display current state
  // Display current state
  console.log("=== CURRENT CATEGORY STATUS ===");
  let totalCurrent = 0;
  for (const [, cat] of Object.entries(categoryMap)) {
    console.log(cat.name + " (" + cat.id + "): " + cat.productCount + " products");
    totalCurrent += cat.productCount;
  }
  console.log("Total current products: " + totalCurrent);

  // Determine which categories need products
  const deficientCategories = [];
  for (const [, cat] of Object.entries(categoryMap)) {
    if (cat.productCount < 2) {
      const needed = 2 - cat.productCount;
      deficientCategories.push({ ...cat, needed });
    }
  }

  // Map category _id to predefined products by name match
  const categoryNameToProducts = {
    "Mens Watches": "mens-watches",
    "Womens Dresses": "womens-dresses",
    "Womens Bags": "womens-bags",
    "Sunglasses": "sunglasses",
    "Tops": "tops"
  };

  if (deficientCategories.length === 0) {
    console.log("All categories already have 2+ products. Nothing to do.");
    mongoose.connection.close();
    return;
  }

  console.log("\n=== CATEGORIES NEEDING PRODUCTS ===");
  deficientCategories.forEach(cat => {
    console.log(cat.name + " (" + cat.slug + "): needs " + cat.needed + " more products");
  });

  // Define products to top up each category using search endpoint
  // Each entry: [categorySlug, minImageUrlCheck, productDescriptions]
  // Product description: [title, sku, price, imageUrl]
  const topUpProducts = {
    "mens-watches": [
      { title: "Brown Leather Belt Watch", sku: "MEN-FAS-BRO-093", price: 89.99, image: "https://cdn.dummyjson.com/product-images/mens-watches/brown-leather-belt-watch/1.webp" },
      { title: "Longines Master Collection", sku: "MEN-LON-LON-094", price: 1499.99, image: "https://cdn.dummyjson.com/product-images/mens-watches/longines-master-collection/1.webp" }
    ],
    "womens-dresses": [
      { title: "Black Women's Gown", sku: "WOM-BRD-BLA-177", price: 129.99, image: "https://cdn.dummyjson.com/product-images/womens-dresses/black-women's-gown/1.webp" },
      { title: "Corset Leather With Skirt", sku: "WOM-BRD-COR-178", price: 89.99, image: "https://cdn.dummyjson.com/product-images/womens-dresses/corset-leather-with-skirt/1.webp" }
    ],
    "womens-bags": [
      { title: "Blue Women's Handbag", sku: "WOM-FAS-BLU-172", price: 49.99, image: "https://cdn.dummyjson.com/product-images/womens-bags/blue-women's-handbag/1.webp" },
      { title: "Heshe Women's Leather Bag", sku: "WOM-HES-HES-173", price: 129.99, image: "https://cdn.dummyjson.com/product-images/womens-bags/heshe-women's-leather-bag/1.webp" }
    ],
    "sunglasses": [
      { title: "Black Sun Glasses", sku: "SUN-FAS-BLA-154", price: 29.99, image: "https://cdn.dummyjson.com/product-images/sunglasses/black-sun-glasses/1.webp" },
      { title: "Classic Sun Glasses", sku: "SUN-FAS-CLA-155", price: 24.99, image: "https://cdn.dummyjson.com/product-images/sunglasses/classic-sun-glasses/1.webp" }
    ],
    "tops": [
      { title: "Blue Frock", sku: "TOP-BRD-BLU-162", price: 29.99, image: "https://cdn.dummyjson.com/product-images/tops/blue-frock/1.webp" },
      { title: "Gray Dress", sku: "TOP-BRD-GRA-164", price: 34.99, image: "https://cdn.dummyjson.com/product-images/tops/gray-dress/1.webp" }
    ]
  };

  const productsToInsert = [];

for (const cat of deficientCategories) {
    const categoryName = cat.name;
    const slug = categoryNameToProducts[categoryName];
    console.log("\n  Processing category: " + categoryName);

    if (!slug || !topUpProducts[slug]) {
      console.log("    No predefined products for category " + categoryName + ", skipping.");
      continue;
    }

    const productsForCat = topUpProducts[slug];
    const alreadyExists = existingProducts.map(p => p.slug);
    const skuAlreadyExists = existingProducts.map(p => p.sku);

    let insertedForThisCat = 0;
    for (const prod of productsForCat) {
      if (insertedForThisCat >= cat.needed) break;

      const productSlug = prod.slug || generateSlug(prod.title);

      // Skip if slug or sku already exists in DB
      if (alreadyExists.includes(productSlug) || skuAlreadyExists.includes(prod.sku)) {
        console.log("    Skipping " + prod.title + " (slug/sku already exists)");
        continue;
      }

      // Verify image URL starts with https://
      if (!prod.image || !prod.image.startsWith("https://")) {
        console.log("    Skipping " + prod.title + " (no https image: " + prod.image + ")");
        continue;
      }

      // Build product matching exact schema of existing products
      const newProduct = new Product({
        title: prod.title,
        brand: "",
        description: "",
        shortDescription: prod.title,
        sku: prod.sku,
        slug: productSlug,
        price: prod.price,
        images: [{ url: prod.image, isMain: true }],
        discountPrice: undefined,
        discountType: undefined,
        discountDate: undefined,
        sizes: ["S", "M", "L", "XL"],
        colors: ["Black", "White", "Blue"],
        tags: [],
        stock: 5 + Math.floor(Math.random() * 10),
        rating: 0,
        numReviews: 0,
        status: "pending",
        category: cat.id,
        subCategory: undefined,
        owner: undefined
      });

      productsToInsert.push(newProduct);
      insertedForThisCat++;
      alreadyExists.push(productSlug);
      skuAlreadyExists.push(prod.sku);
    }

    console.log("    Selected " + insertedForThisCat + " product(s) for " + cat.name);
  }

  // Idempotency: check if any of these products already exist by slug/sku
  console.log("\n=== IDENTITY CHECK ===");
  let skipCount = 0;
  const finalProducts = [];
  for (const prod of productsToInsert) {
    const exists = await Product.findOne({ slug: prod.slug });
    if (exists) {
      console.log("  Skipping " + prod.title + " - already exists (slug: " + prod.slug + ")");
      skipCount++;
    } else {
      finalProducts.push(prod);
    }
  }

  console.log("Would insert " + finalProducts.length + " new products (skipped " + skipCount + " duplicates)");

  // Actually insert the products
  if (finalProducts.length > 0) {
    await Product.insertMany(finalProducts);
    console.log("Inserted " + finalProducts.length + " products successfully");
  } else {
    console.log("No new products to insert");
  }

  // Final count verification
  const finalProductsCount = await Product.countDocuments({});
  console.log("Total products after top-up: " + finalProductsCount);

  // Verify per category
  console.log("\n=== FINAL CATEGORY STATUS ===");
  const finalCategoryMap = {};
  const finalCats = await Category.find({}).lean();
  for (const c of finalCats) {
    finalCategoryMap[c._id] = { name: c.name, slug: c.slug, productCount: 0 };
  }

  const finalProds = await Product.find({}).lean();
  finalProds.forEach(p => {
    if (finalCategoryMap[p.category]) {
      finalCategoryMap[p.category].productCount++;
    }
  });

  let totalFinal = 0;
  for (const [, cat] of Object.entries(finalCategoryMap)) {
    console.log(cat.name + " (" + cat.slug + "): " + cat.productCount + " products");
    totalFinal += cat.productCount;
  }
  console.log("Total final products: " + totalFinal);

  console.log("\n=== TOP-UP COMPLETE ===");
  mongoose.connection.close();
}

run().catch(err => {
  console.error("Top-up failed: " + err.message);
  mongoose.connection.close();
  process.exit(1);
});