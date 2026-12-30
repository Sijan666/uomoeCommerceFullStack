import { getAssetUrl } from "./api";

export const slugifyProductTitle = (value) =>
  String(value || "product")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const getRelationName = (relation, fallback = "") => {
  if (!relation) return fallback;
  if (typeof relation === "string") return relation;
  return relation.name || relation.title || fallback;
};

const getRelationId = (relation) => {
  if (!relation) return "";
  if (typeof relation === "string") return relation;
  return relation._id || relation.id || "";
};

export const normalizeUser = (user = {}) => {
  const rawRole = String(user.role || "user");
  const role = rawRole === "admin" ? "admin" : rawRole === "vendor" ? "vendor" : "customer";

  return {
    id: user._id || user.id || "",
    _id: user._id || user.id || "",
    name: user.fullName || user.name || "",
    fullName: user.fullName || user.name || "",
    email: String(user.email || "").toLowerCase(),
    phone: user.phone || "",
    address: user.address || "",
    city: user.city || "",
    postalCode: user.postalCode || user.zip || "",
    country: user.country || "",
    role,
    backendRole: rawRole,
    status: user.status || "active",
    isVerified: Boolean(user.isVerified),
    terms: Boolean(user.terms),
    createdAt: user.createdAt || "",
    updatedAt: user.updatedAt || "",
  };
};

export const normalizeCategory = (category) => {
  if (!category) return null;
  if (typeof category === "string") {
    return { id: category, name: category, status: "active" };
  }

  return {
    id: category._id || category.id || "",
    _id: category._id || category.id || "",
    name: category.name || "",
    status: category.status || "active",
    owner: category.owner || null,
  };
};

export const normalizeProduct = (product = {}) => {
  const id = product._id || product.id || "";
  const title = product.title || "Untitled product";
  const price = Number(product.price) || 0;
  const discountType = product.discountType || "";
  const discountPrice = Number(product.discountPrice) || 0;
  let discountPercentage = Number(product.discountPercentage) || 0;

  if (!discountPercentage && discountPrice > 0) {
    if (discountType === "percent") {
      discountPercentage = discountPrice;
    } else if (discountType === "fixed" && price > 0) {
      discountPercentage = (discountPrice / price) * 100;
    }
  }

  const rawImages = Array.isArray(product.images) ? product.images : [];
  const imageUrls = rawImages
    .map((image) => (typeof image === "string" ? image : image?.url))
    .filter(Boolean)
    .map(getAssetUrl);
  const mainImage = rawImages.find((image) => image && typeof image === "object" && image.isMain);
  const thumbnail = getAssetUrl(
    product.thumbnail || product.image || mainImage?.url || imageUrls[0] || "",
  );
  const images = imageUrls.length ? imageUrls : thumbnail ? [thumbnail] : [];
  const offerPrice =
    discountPercentage > 0
      ? Number((price * (1 - discountPercentage / 100)).toFixed(2))
      : product.offerPrice ?? null;
  const categoryName = getRelationName(product.category, product.category || "General");
  const subCategoryName = getRelationName(product.subCategory, product.subCategory || "");

  return {
    ...product,
    id,
    _id: id,
    slug: product.slug || `${slugifyProductTitle(title)}-${id}`,
    title,
    brand: product.brand || "UOMO",
    category: categoryName || "General",
    categoryId: getRelationId(product.category),
    categoryStatus: product.category?.status || "",
    subCategory: subCategoryName,
    subCategoryId: getRelationId(product.subCategory),
    price,
    discountPercentage: Number(discountPercentage.toFixed(2)),
    offerPrice,
    discountType,
    discountPrice,
    thumbnail,
    image: thumbnail,
    images,
    rating: Number(product.rating) || 0,
    numReviews: Number(product.numReviews) || 0,
    stock: Number(product.stock) || 0,
    description: product.description || "",
    shortDescription: product.shortDescription || "",
    sku: product.sku || "",
    status: product.status || "pending",
    tags: Array.isArray(product.tags) ? product.tags : [],
    colors: Array.isArray(product.colors)
      ? product.colors.map((color) => String(color || "").trim()).filter(Boolean)
      : [],
    sizes: Array.isArray(product.sizes)
      ? product.sizes.map((size) => String(size || "").trim()).filter(Boolean)
      : [],
    owner: product.owner || null,
    createdAt: product.createdAt || "",
    updatedAt: product.updatedAt || "",
  };
};

export const DEFAULT_STORE_SETTINGS = {
  storeName: "UOMO Archive",
  supportEmail: "concierge@uomo-archive.com",
  supportPhone: "",
  currency: "USD",
  freeShippingThreshold: 150,
  taxRate: 8.25,
  maintenanceMode: false,
  maintenanceMessage: "",
  announcementEnabled: true,
  announcementText: "Complimentary express delivery on orders over $150.",
  flashSaleEnabled: false,
  flashSaleBadge: "",
  flashSaleTitle: "",
  flashSaleMessage: "",
  flashSaleEndsAt: "",
  manualBkashNumber: "01312-345678",
  manualNagadNumber: "01812-345678",
  manualBankName: "UOMO Atelier · City Bank",
  manualBankAccountName: "UOMO Commerce Ltd.",
  manualBankAccountNumber: "0123456789012",
  manualPaymentNote:
    "Send the exact order total and include your Order ID in the reference. Our concierge verifies transfers within 1 business day.",
};

export const normalizeStoreSettings = (settings = {}) => {
  const source = settings && typeof settings === "object" ? settings : {};

  return {
    ...DEFAULT_STORE_SETTINGS,
    ...source,
    storeName: String(source.storeName ?? DEFAULT_STORE_SETTINGS.storeName),
    supportEmail: String(source.supportEmail ?? DEFAULT_STORE_SETTINGS.supportEmail),
    supportPhone: String(source.supportPhone ?? DEFAULT_STORE_SETTINGS.supportPhone),
    currency: String(source.currency ?? DEFAULT_STORE_SETTINGS.currency),
    freeShippingThreshold: Math.max(
      0,
      Number(source.freeShippingThreshold ?? DEFAULT_STORE_SETTINGS.freeShippingThreshold) || 0,
    ),
    taxRate: Math.min(
      100,
      Math.max(0, Number(source.taxRate ?? DEFAULT_STORE_SETTINGS.taxRate) || 0),
    ),
    maintenanceMode: Boolean(source.maintenanceMode),
    maintenanceMessage: String(source.maintenanceMessage ?? ""),
    announcementEnabled:
      source.announcementEnabled === undefined
        ? DEFAULT_STORE_SETTINGS.announcementEnabled
        : Boolean(source.announcementEnabled),
    announcementText: String(
      source.announcementText ?? DEFAULT_STORE_SETTINGS.announcementText,
    ),
    flashSaleEnabled: Boolean(source.flashSaleEnabled),
    flashSaleBadge: String(source.flashSaleBadge ?? ""),
    flashSaleTitle: String(source.flashSaleTitle ?? ""),
    flashSaleMessage: String(source.flashSaleMessage ?? ""),
    flashSaleEndsAt: source.flashSaleEndsAt
      ? new Date(source.flashSaleEndsAt).toISOString()
      : "",
    manualBkashNumber: String(
      source.manualBkashNumber ?? DEFAULT_STORE_SETTINGS.manualBkashNumber,
    ),
    manualNagadNumber: String(
      source.manualNagadNumber ?? DEFAULT_STORE_SETTINGS.manualNagadNumber,
    ),
    manualBankName: String(
      source.manualBankName ?? DEFAULT_STORE_SETTINGS.manualBankName,
    ),
    manualBankAccountName: String(
      source.manualBankAccountName ?? DEFAULT_STORE_SETTINGS.manualBankAccountName,
    ),
    manualBankAccountNumber: String(
      source.manualBankAccountNumber ?? DEFAULT_STORE_SETTINGS.manualBankAccountNumber,
    ),
    manualPaymentNote: String(
      source.manualPaymentNote ?? DEFAULT_STORE_SETTINGS.manualPaymentNote,
    ),
  };
};

export const normalizeCartItem = (cartItem = {}) => {
  const rawProduct =
    cartItem.productId && typeof cartItem.productId === "object"
      ? normalizeProduct(cartItem.productId)
      : null;

  if (!rawProduct?.id) return null;

  return {
    cartId: cartItem._id || cartItem.id || "",
    id: rawProduct.id,
    productId: rawProduct.id,
    title: rawProduct.title,
    slug: rawProduct.slug,
    price: Number(rawProduct.offerPrice ?? rawProduct.price) || 0,
    originalPrice: rawProduct.price,
    image: rawProduct.thumbnail,
    thumbnail: rawProduct.thumbnail,
    quantity: Math.max(0, Number(cartItem.quantity) || 0),
    stock: rawProduct.stock,
    size: String(cartItem.size || "").trim(),
    color: String(cartItem.color || "").trim(),
    product: rawProduct,
    owner: cartItem.owner || "",
  };
};

export const normalizeCartSummary = (summary = {}, items = []) => {
  const subtotal = items.reduce(
    (sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 0),
    0,
  );

  return {
    totalItems: Number(summary.totalItems) || items.length,
    totalQuantity:
      Number(summary.totalQuantity) ||
      items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0),
    subtotal: Number.isFinite(Number(summary.subtotal))
      ? Number(summary.subtotal)
      : Number(subtotal.toFixed(2)),
    total: Number.isFinite(Number(summary.total))
      ? Number(summary.total)
      : Number(subtotal.toFixed(2)),
  };
};

export const normalizeCoupon = (coupon = {}) => ({
  id: coupon._id || coupon.id || "",
  _id: coupon._id || coupon.id || "",
  code: String(coupon.code || "").trim().toUpperCase(),
  couponType: coupon.couponType || "fixed",
  couponAmount: Number(coupon.couponAmount) || 0,
  minimumAmount: Number(coupon.minimumAmount) || 0,
  expiry: coupon.expiryDate ? new Date(coupon.expiryDate).toISOString().slice(0, 10) : "",
  status: coupon.status || "active",
  owner: coupon.owner || null,
  redeemCustomers: Array.isArray(coupon.redeemCustomers) ? coupon.redeemCustomers : [],
  createdAt: coupon.createdAt || "",
  updatedAt: coupon.updatedAt || "",
});

export const normalizeCouponValidation = (result = {}) => ({
  code: String(result.code || "").trim().toUpperCase(),
  couponType: result.couponType || "fixed",
  couponAmount: Number(result.couponAmount) || 0,
  minimumAmount: Number(result.minimumAmount) || 0,
  subtotal: Number(result.subtotal) || 0,
  discount: Number(result.discount) || 0,
  total: Number(result.total) || 0,
});

export const normalizeOrder = (order = {}) => {
  const id = order._id || order.id || "";
  const rawProducts = Array.isArray(order.products)
    ? order.products
    : Array.isArray(order.items)
      ? order.items
      : [];
  const items = rawProducts
    .map((item, index) => {
      const product =
        item.productId && typeof item.productId === "object"
          ? normalizeProduct(item.productId)
          : null;
      const productId =
        product?.id ||
        (typeof item.productId === "string" ? item.productId : item.productId?._id) ||
        item.id ||
        "";
      const imageSource = item.image || item.thumbnail || product?.thumbnail || "";
      const normalizedImage = imageSource
        ? getAssetUrl(imageSource)
        : getAssetUrl(product?.thumbnail || "");

      return {
        id: productId || `${id}-item-${index}`,
        cartId: item._id || item.cartId || "",
        productId,
        title: item.title || product?.title || "Archive piece",
        slug: item.slug || product?.slug || "",
        image: normalizedImage,
        thumbnail: normalizedImage,
        price: Number(item.price ?? product?.offerPrice ?? product?.price) || 0,
        quantity: Number(item.quantity) || 0,
        size: item.size || "",
        color: item.color || "",
        owner: item.owner || "",
        product,
      };
    })
    .filter((item) => item.productId || item.title);

  const shippingAddress =
    order.shippingAddress && typeof order.shippingAddress === "object"
      ? {
          street: order.shippingAddress.street || order.shippingAddress.address || "",
          apartment: order.shippingAddress.apartment || "",
          city: order.shippingAddress.city || "",
          postalCode: order.shippingAddress.postalCode || "",
          country: order.shippingAddress.country || "",
        }
      : { street: "", apartment: "", city: "", postalCode: "", country: "" };
  const owner =
    order.owner && typeof order.owner === "object"
      ? normalizeUser(order.owner)
      : { id: order.owner || "", _id: order.owner || "" };
  const fullName =
    order.fullName ||
    order.customerName ||
    [order.customer?.firstName, order.customer?.lastName].filter(Boolean).join(" ") ||
    order.customer?.name ||
    owner.name ||
    "Guest customer";
  const email = order.email || order.customer?.email || owner.email || "";
  const phone =
    order.phone ||
    order.customer?.phone ||
    shippingAddress.phone ||
    owner.phone ||
    "";
  const fallbackSubtotal = items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );
  const normalizedOrderStatus = String(order.status || "pending").toLowerCase();
  const paymentStatus = ["paid", "processing", "shipped", "delivered"].includes(
    normalizedOrderStatus,
  )
    ? "paid"
    : order.paymentStatus ||
      (["failed", "cancelled"].includes(normalizedOrderStatus)
        ? normalizedOrderStatus
        : "pending");

  return {
    ...order,
    id,
    _id: id,
    tran_id: order.tran_id || "",
    trackingId: order.trackingId || order.tran_id || id,
    owner,
    fullName,
    customerName: fullName,
    customer: {
      ...(order.customer && typeof order.customer === "object" ? order.customer : {}),
      name: fullName,
      firstName: order.customer?.firstName || fullName.split(/\s+/)[0] || "",
      lastName:
        order.customer?.lastName ||
        fullName.split(/\s+/).slice(1).join(" ") ||
        "",
      email,
      phone,
      address: shippingAddress.street,
      city: shippingAddress.city,
      postalCode: shippingAddress.postalCode,
      country: shippingAddress.country,
    },
    email,
    phone,
    shippingAddress,
    shipping: order.shipping || order.deliveryMethod || "Delivery",
    desc: order.desc || "",
    paymentMethod: order.paymentMethod || "Credit / Debit Card",
    paymentStatus,
    orderStatus: order.orderStatus || normalizedOrderStatus,
    trxId: order.trxId || "",
    senderNumber: order.senderNumber || "",
    demoPayment: Boolean(order.demoPayment),
    status: order.status || "pending",
    subtotal: Number(order.subtotal ?? fallbackSubtotal) || 0,
    discount: Number(order.discount) || 0,
    shippingCost: Number(order.shippingCost) || 0,
    tax: Number(order.tax) || 0,
    total: Number(order.amount ?? order.total) || 0,
    amount: Number(order.amount ?? order.total) || 0,
    coupon: order.coupon || "",
    products: rawProducts,
    items,
    createdAt: order.createdAt || "",
    updatedAt: order.updatedAt || "",
  };
};

export const normalizeReview = (review = {}) => {
  const reviewer =
    review.user && typeof review.user === "object" ? review.user : null;
  const reviewerName =
    review.reviewerName ||
    review.name ||
    reviewer?.fullName ||
    reviewer?.name ||
    review.userName ||
    "UOMO client";
  const images = Array.isArray(review.images)
    ? review.images
        .map((image) => (typeof image === "string" ? image : image?.url))
        .filter(Boolean)
        .map(getAssetUrl)
    : [];

  return {
    id: review._id || review.id || "",
    productId:
      typeof review.product === "object"
        ? review.product?._id || review.product?.id || ""
        : review.product || "",
    userId: reviewer?._id || (typeof review.user === "string" ? review.user : ""),
    reviewerName,
    name: reviewerName,
    productTitle:
      review.productTitle ||
      (review.product && typeof review.product === "object" ? review.product.title || "" : ""),
    headline: review.headline || review.title || "",
    title: review.headline || review.title || "",
    comment: review.comment || review.body || "",
    body: review.comment || review.body || "",
    rating: Number(review.rating) || 0,
    images,
    date: review.createdAt || review.date || "",
    createdAt: review.createdAt || "",
    updatedAt: review.updatedAt || "",
  };
};
