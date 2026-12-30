import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  fetchCategories,
  fetchProducts,
  slugifyProductTitle as slugify,
  createAdminProduct,
  updateAdminProduct,
  deleteAdminProduct,
} from "../services/productApi";
import {
  changePasswordRequest,
  fetchCurrentUser,
  googleLoginRequest,
  loginRequest,
  logoutRequest,
  registerRequest,
  updateProfileRequest,
} from "../services/authApi";
import {
  addCartItem,
  fetchCart,
  removeCartItem,
  updateCartQuantity,
  validateCoupon as validateCouponRequest,
} from "../services/cartApi";
import {
  addWishlistItem,
  fetchWishlist,
  removeWishlistItem,
} from "../services/wishlistApi";
import {
  cancelUserOrder,
  createPayment,
  fetchUserOrders,
  reorderOrder,
  retryOrderPayment,
  verifyPayment,
} from "../services/orderApi";
import {
  fetchAdminOrders,
  updateAdminOrderStatus,
  fetchAdminSettings,
  updateAdminSettings,
} from "../services/adminApi";
import { fetchStoreSettings } from "../services/storeApi";
import { fetchBoutiques } from "../services/clientServiceApi";
import { normalizeCartSummary, normalizeStoreSettings } from "../services/mappers";
import { AUTH_EXPIRED_EVENT, getErrorMessage, getToken } from "../services/api";
import Loader from "../components/Loader";

const ShopContext = createContext(null);

const EMPTY_CART_SUMMARY = {
  totalItems: 0,
  totalQuantity: 0,
  subtotal: 0,
  total: 0,
};

const mapWishlist = (items = []) => ({
  ids: items.map((product) => String(product.id)),
  products: items,
});

const isCustomerAccount = (account) => account?.backendRole === "user" || account?.backendRole === "admin";

const isAdminAccount = (account) => account?.backendRole === "admin";

export function ShopProvider({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [boutiques, setBoutiques] = useState([]);
  const [settings, setSettings] = useState(() => normalizeStoreSettings({}));
  const [loading, setLoading] = useState(true);
  const [cart, setCart] = useState([]);
  const [cartSummary, setCartSummary] = useState(EMPTY_CART_SUMMARY);
  const [wishlistProducts, setWishlistProducts] = useState([]);
  const [coupon, setCoupon] = useState(null);
  const [couponDetails, setCouponDetails] = useState(null);
  const [shipping, setShipping] = useState("Standard Atelier Delivery");
  const [user, setUser] = useState(null);
  const [orders, setOrders] = useState([]);
  const [commerceError, setCommerceError] = useState("");
  const cartItemsRef = useRef([]);
  const cartSummaryRef = useRef(EMPTY_CART_SUMMARY);
  const wishlistProductsRef = useRef([]);
  const cartQueueRef = useRef(Promise.resolve());
  const wishlistQueueRef = useRef(Promise.resolve());
  const cartVersionRef = useRef(0);
  const wishlistVersionRef = useRef(0);
  const sessionVersionRef = useRef(0);

  const roundMoney = (value) => Number((Number(value) || 0).toFixed(2));
  const subtotal = roundMoney(Math.max(0, Number(cartSummary.subtotal) || 0));
  const discount = roundMoney(
    Math.min(Math.max(0, Number(couponDetails?.discount) || 0), subtotal),
  );
  const discountedSubtotal = roundMoney(Math.max(0, subtotal - discount));
  const rawThreshold = Number(settings.freeShippingThreshold);
  const shippingThreshold =
    settings.freeShippingThreshold !== undefined &&
    settings.freeShippingThreshold !== null &&
    Number.isFinite(rawThreshold)
      ? Math.max(0, rawThreshold)
      : 150;
  const deliveryKey = String(shipping || "").trim().toLowerCase();
  const shippingCost = roundMoney(
    deliveryKey.includes("pickup") || deliveryKey.includes("local")
      ? 0
      : deliveryKey.includes("same-day") ||
          deliveryKey.includes("sameday") ||
          deliveryKey.includes("concierge")
        ? 25
        : deliveryKey.includes("express") || deliveryKey.includes("courier")
          ? subtotal >= 250
            ? 0
            : 15
          : deliveryKey.includes("free")
            ? 0
            : subtotal >= shippingThreshold
              ? 0
              : 10,
  );
  const rawTaxRate = Number(settings.taxRate);
  const taxRate =
    settings.taxRate !== undefined &&
    settings.taxRate !== null &&
    Number.isFinite(rawTaxRate)
      ? Math.min(100, Math.max(0, rawTaxRate))
      : 8.25;
  const tax = roundMoney((discountedSubtotal * taxRate) / 100);
  const total = roundMoney(
    Math.max(0, discountedSubtotal + shippingCost + tax),
  );
  const wishlist = useMemo(
    () => mapWishlist(wishlistProducts).ids,
    [wishlistProducts],
  );

  const redirectToLogin = useCallback(() => {
    const from = `${location.pathname}${location.search}`;
    navigate("/login", { state: { from } });
  }, [location.pathname, location.search, navigate]);

  const applyCartState = useCallback((data) => {
    const items = Array.isArray(data?.items) ? data.items : [];
    const summary = data?.summary || EMPTY_CART_SUMMARY;
    cartItemsRef.current = items;
    cartSummaryRef.current = summary;
    setCart(items);
    setCartSummary(summary);
  }, []);

  const applyWishlistState = useCallback((items) => {
    const nextItems = Array.isArray(items) ? items : [];
    wishlistProductsRef.current = nextItems;
    setWishlistProducts(nextItems);
    return mapWishlist(nextItems);
  }, []);

  const clearCoupon = useCallback(() => {
    setCoupon(null);
    setCouponDetails(null);
  }, []);

  const clearCommerceState = useCallback(() => {
    applyCartState({ items: [], summary: EMPTY_CART_SUMMARY });
    applyWishlistState([]);
    setOrders([]);
    setCommerceError("");
    clearCoupon();
  }, [applyCartState, applyWishlistState, clearCoupon]);

  const reportCommerceError = useCallback((error, fallbackMessage) => {
    const message = getErrorMessage(error, fallbackMessage);
    console.error(`[ERROR] ${message}`);
    setCommerceError(message);
    return message;
  }, []);

  const refreshProducts = useCallback(async () => {
    const [productResult, categoryResult] = await Promise.allSettled([
      fetchProducts(),
      fetchCategories(),
    ]);

    if (productResult.status === "fulfilled") {
      setProducts(productResult.value);
    }
    if (categoryResult.status === "fulfilled") {
      setCategories(categoryResult.value);
    }

    return productResult.status === "fulfilled" ? productResult.value : [];
  }, []);

  const refreshSettings = useCallback(async () => {
    const nextSettings = await fetchStoreSettings();
    setSettings(nextSettings);
    return nextSettings;
  }, []);

  const refreshBoutiques = useCallback(async () => {
    const nextBoutiques = await fetchBoutiques();
    setBoutiques(nextBoutiques);
    return nextBoutiques;
  }, []);

  const refreshOrders = useCallback(
    async (account = user) => {
      if (!account) {
        setOrders([]);
        return [];
      }

      try {
        const nextOrders = isAdminAccount(account)
          ? await fetchAdminOrders()
          : isCustomerAccount(account)
            ? await fetchUserOrders()
            : [];
        setOrders(nextOrders);
        return nextOrders;
      } catch (error) {
        if (account === user) setOrders([]);
        throw error;
      }
    },
    [user],
  );

  const loadWishlist = useCallback(async () => {
    const items = await fetchWishlist();
    return applyWishlistState(items);
  }, [applyWishlistState]);

  useEffect(() => {
    let active = true;
    const version = ++sessionVersionRef.current;

    const bootstrap = async () => {
      const [productResult, categoryResult, settingsResult, boutiqueResult] =
        await Promise.allSettled([
          fetchProducts(),
          fetchCategories(),
          fetchStoreSettings(),
          fetchBoutiques(),
        ]);

      if (!active) return;

      if (productResult.status === "fulfilled") setProducts(productResult.value);
      if (categoryResult.status === "fulfilled") setCategories(categoryResult.value);
      if (settingsResult.status === "fulfilled") setSettings(settingsResult.value);
      if (boutiqueResult.status === "fulfilled") setBoutiques(boutiqueResult.value);

      if (getToken()) {
        try {
          const account = await fetchCurrentUser();
          if (!active || version !== sessionVersionRef.current) return;
          setUser(account);

          const [cartResult, wishlistResult, ordersResult] = await Promise.allSettled([
            isCustomerAccount(account)
              ? fetchCart(account.id)
              : Promise.resolve({ items: [], summary: EMPTY_CART_SUMMARY }),
            isCustomerAccount(account) ? fetchWishlist() : Promise.resolve([]),
            isAdminAccount(account)
              ? fetchAdminOrders()
              : isCustomerAccount(account)
                ? fetchUserOrders()
                : Promise.resolve([]),
          ]);

          if (!active || version !== sessionVersionRef.current) return;

          if (cartResult.status === "fulfilled") {
            applyCartState({
              items: cartResult.value.items,
              summary: cartResult.value.summary,
            });
          }
          if (wishlistResult.status === "fulfilled") {
            applyWishlistState(wishlistResult.value);
          }
          if (ordersResult.status === "fulfilled") {
            setOrders(ordersResult.value);
          }
        } catch {
          if (active && version === sessionVersionRef.current) {
            logoutRequest();
            setUser(null);
            clearCommerceState();
          }
        }
      }

      if (active) setLoading(false);
    };

    bootstrap();

    return () => {
      active = false;
    };
  }, [applyCartState, applyWishlistState, clearCommerceState]);

  useEffect(() => {
    const handleAuthExpired = () => {
      sessionVersionRef.current += 1;
      setUser(null);
      clearCommerceState();
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
  }, [clearCommerceState]);

  const requireCustomer = useCallback(() => {
    if (!user) {
      redirectToLogin();
      return false;
    }
    if (!isCustomerAccount(user)) {
      return false;
    }
    return true;
  }, [redirectToLogin, user]);

  const loadAccountCommerce = useCallback(
    async (account) => {
      if (!account) {
        clearCommerceState();
        return;
      }

      const [cartResult, wishlistResult, ordersResult] = await Promise.allSettled([
        isCustomerAccount(account)
          ? fetchCart(account.id)
          : Promise.resolve({ items: [], summary: EMPTY_CART_SUMMARY }),
        isCustomerAccount(account) ? fetchWishlist() : Promise.resolve([]),
        isAdminAccount(account)
          ? fetchAdminOrders()
          : isCustomerAccount(account)
            ? fetchUserOrders()
            : Promise.resolve([]),
      ]);

      if (cartResult.status === "fulfilled") {
        applyCartState({
          items: cartResult.value.items,
          summary: cartResult.value.summary,
        });
      } else {
        applyCartState({ items: [], summary: EMPTY_CART_SUMMARY });
      }

      if (wishlistResult.status === "fulfilled") {
        applyWishlistState(wishlistResult.value);
      } else {
        applyWishlistState([]);
      }

      if (ordersResult.status === "fulfilled") {
        setOrders(ordersResult.value);
      } else {
        setOrders([]);
      }
    },
    [applyCartState, applyWishlistState, clearCommerceState],
  );

  const runCartMutation = useCallback(
    async (operation, optimisticItems, { clearPromo = true } = {}) => {
      setCommerceError("");
      const version = ++cartVersionRef.current;

      const snapshot = {
        items: cartItemsRef.current,
        summary: cartSummaryRef.current,
      };

      const nextItems =
        typeof optimisticItems === "function"
          ? optimisticItems(snapshot.items)
          : optimisticItems;

      if (Array.isArray(nextItems)) {
        const summary = normalizeCartSummary({}, nextItems);
        cartItemsRef.current = nextItems;
        cartSummaryRef.current = summary;
        setCart(nextItems);
        setCartSummary(summary);
      }

      const revert = () => {
        cartItemsRef.current = snapshot.items;
        cartSummaryRef.current = snapshot.summary;
        setCart(snapshot.items);
        setCartSummary(snapshot.summary);
      };

      const task = cartQueueRef.current
        .catch(() => {})
        .then(async () => {
          if (!user || !isCustomerAccount(user)) {
            throw new Error("Sign in with a customer account to manage your bag.");
          }

          const result = await operation(user);
          if (result && version === cartVersionRef.current) {
            applyCartState(result);
          }
          if (clearPromo) clearCoupon();
          if (version === cartVersionRef.current) {
            setCommerceError("");
          }
          return result;
        });

      cartQueueRef.current = task.catch(() => {});

      try {
        return await task;
      } catch (error) {
        revert();
        reportCommerceError(error, "Could not update your bag.");
        throw error;
      }
    },
    [applyCartState, clearCoupon, reportCommerceError, user],
  );

  const refreshCart = useCallback(async () => {
    if (!user || !isCustomerAccount(user) || !getToken()) {
      applyCartState({ items: [], summary: EMPTY_CART_SUMMARY });
      return { items: [], summary: EMPTY_CART_SUMMARY };
    }

    const data = await fetchCart(user.id);
    applyCartState(data);
    return data;
  }, [applyCartState, user]);

  const addToCart = useCallback(
    async (item, options = {}) => {
      if (!requireCustomer()) return false;

      const productId = item?.id || item?.productId || item?._id;
      if (!productId) return false;

      const quantity = Math.max(1, Math.floor(Number(options.quantity) || 1));
      const size = String(options.size ?? item.size ?? "").trim();
      const color = String(options.color ?? item.color ?? "").trim();
      const optimisticKey = `${productId}::${size}::${color}`;
      const optimisticItem = {
        cartId: `optimistic-${optimisticKey}`,
        id: productId,
        productId,
        title: item.title || "Product",
        slug: item.slug || "",
        price: Number(item.offerPrice ?? item.price) || 0,
        originalPrice: Number(item.price) || 0,
        image: item.thumbnail || item.images?.[0] || item.image || "",
        thumbnail: item.thumbnail || item.images?.[0] || item.image || "",
        quantity,
        stock: Number(item.stock) || 0,
        size,
        color,
        product: item,
        owner: user?.id || user?._id || "",
      };

      const optimisticItems = (items) => {
        const existingIndex = items.findIndex(
          (row) =>
            String(row.id) === String(productId) &&
            String(row.size || "").trim() === size &&
            String(row.color || "").trim() === color,
        );

        if (existingIndex >= 0) {
          return items.map((row, index) =>
            index === existingIndex
              ? { ...row, quantity: Number(row.quantity || 0) + quantity }
              : row,
          );
        }

        return [...items, optimisticItem];
      };

      await runCartMutation(
        () => addCartItem(productId, quantity, size, color),
        optimisticItems,
      );
      return true;
    },
    [requireCustomer, runCartMutation, user],
  );

  const changeQuantity = useCallback(
    async (id, delta, size, color) => {
      if (!requireCustomer()) return false;

      const findRow = (items) =>
        items.find(
          (item) =>
            String(item.id) === String(id) &&
            (size == null || String(item.size || "") === String(size)) &&
            (color == null || String(item.color || "") === String(color)),
        );

      const row = findRow(cartItemsRef.current);
      if (!row?.cartId) return false;

      const amount = Math.abs(Number(delta) || 1);
      const type = Number(delta) >= 0 ? "plus" : "minus";

      const optimisticItems = (items) => {
        const target = findRow(items);
        if (!target) return items;

        const nextQuantity =
          type === "plus"
            ? Number(target.quantity || 0) + amount
            : Number(target.quantity || 0) - amount;

        if (nextQuantity < 1) {
          return items.filter((entry) => entry.cartId !== target.cartId);
        }

        return items.map((entry) =>
          entry.cartId === target.cartId ? { ...entry, quantity: nextQuantity } : entry,
        );
      };

      try {
        await runCartMutation(
          () => updateCartQuantity(row.cartId, type, amount),
          optimisticItems,
        );
        return true;
      } catch {
        return false;
      }
    },
    [requireCustomer, runCartMutation],
  );

  const removeFromCart = useCallback(
    async (id, size, color) => {
      if (!requireCustomer()) return false;

      const findRow = (items) =>
        items.find(
          (item) =>
            String(item.id) === String(id) &&
            (size == null || String(item.size || "") === String(size)) &&
            (color == null || String(item.color || "") === String(color)),
        );

      const row = findRow(cartItemsRef.current);
      if (!row?.cartId) return false;

      const optimisticItems = (items) => {
        const target = findRow(items);
        if (!target) return items;
        return items.filter((entry) => entry.cartId !== target.cartId);
      };

      try {
        await runCartMutation(() => removeCartItem(row.cartId), optimisticItems);
        return true;
      } catch {
        return false;
      }
    },
    [requireCustomer, runCartMutation],
  );

  const applyCoupon = useCallback(
    async (rawCode) => {
      const code = String(rawCode || "").trim().toUpperCase();

      if (!code) {
        clearCoupon();
        return { ok: true, message: "" };
      }

      if (!requireCustomer()) {
        return { ok: false, message: "Sign in with a customer account to apply an offer." };
      }

      if (!cart.length) {
        return { ok: false, message: "Add a piece to your bag before applying an offer." };
      }

      try {
        await cartQueueRef.current.catch(() => {});
        const result = await validateCouponRequest(code);
        setCoupon(result.code);
        setCouponDetails(result);
        return { ok: true, message: `${result.code} applied to your order.`, data: result };
      } catch (error) {
        clearCoupon();
        return {
          ok: false,
          message: getErrorMessage(error, "That promo code could not be applied."),
        };
      }
    },
    [cart.length, clearCoupon, requireCustomer],
  );

  const runWishlistMutation = useCallback(
    async (operation, optimisticItems) => {
      setCommerceError("");
      const version = ++wishlistVersionRef.current;

      const snapshot = wishlistProductsRef.current;
      const nextItems =
        typeof optimisticItems === "function"
          ? optimisticItems(snapshot)
          : optimisticItems;

      if (Array.isArray(nextItems)) {
        applyWishlistState(nextItems);
      }

      const revert = () => {
        applyWishlistState(snapshot);
      };

      const task = wishlistQueueRef.current
        .catch(() => {})
        .then(async () => {
          if (!user || !isCustomerAccount(user)) {
            throw new Error("Sign in with a customer account to save pieces.");
          }
          const items = await operation();
          if (version === wishlistVersionRef.current) {
            applyWishlistState(items);
            setCommerceError("");
          }
          return items;
        });

      wishlistQueueRef.current = task.catch(() => {});

      try {
        return await task;
      } catch (error) {
        revert();
        reportCommerceError(error, "Could not update your wishlist.");
        throw error;
      }
    },
    [applyWishlistState, reportCommerceError, user],
  );

  const toggleWishlist = useCallback(
    async (productId) => {
      if (!requireCustomer() || !productId) return false;

      const currentItems = wishlistProductsRef.current;
      const alreadySaved = currentItems.some(
        (product) => String(product.id) === String(productId),
      );
      const product =
        currentItems.find((entry) => String(entry.id) === String(productId)) ||
        products.find((entry) => String(entry.id) === String(productId));

      const optimisticItems = (items) => {
        if (alreadySaved) {
          return items.filter((entry) => String(entry.id) !== String(productId));
        }
        if (!product) return items;
        return [...items, product];
      };

      try {
        await runWishlistMutation(
          () =>
            alreadySaved
              ? removeWishlistItem(productId)
              : addWishlistItem(productId),
          optimisticItems,
        );
        return true;
      } catch {
        return false;
      }
    },
    [products, requireCustomer, runWishlistMutation],
  );

  const moveWishlistToCart = useCallback(
    async (productId) => {
      if (!requireCustomer()) return false;

      const product =
        wishlistProductsRef.current.find((entry) => String(entry.id) === String(productId)) ||
        products.find((entry) => String(entry.id) === String(productId));

      if (!product) return false;

      try {
        await addToCart(product, { quantity: 1 });
        await runWishlistMutation(
          () => removeWishlistItem(productId),
          (items) => items.filter((entry) => String(entry.id) !== String(productId)),
        );
        return true;
      } catch {
        return false;
      }
    },
    [addToCart, products, requireCustomer, runWishlistMutation],
  );

  const register = useCallback((details = {}) => registerRequest(details), []);

  const login = useCallback(
    async (email, password) => {
      const account = await loginRequest(email, password);
      const version = ++sessionVersionRef.current;
      setUser(account);
      await loadAccountCommerce(account);

      if (version !== sessionVersionRef.current) {
        throw new Error("Your session changed while signing in. Please try again.");
      }

      return account;
    },
    [loadAccountCommerce],
  );

  const logout = useCallback(() => {
    sessionVersionRef.current += 1;
    logoutRequest();
    setUser(null);
    clearCommerceState();
  }, [clearCommerceState]);

  const googleLogin = useCallback(
    async (credential) => {
      const account = await googleLoginRequest(credential);
      const version = ++sessionVersionRef.current;
      setUser(account);
      await loadAccountCommerce(account);

      if (version !== sessionVersionRef.current) {
        throw new Error("Your session changed while signing in. Please try again.");
      }

      return account;
    },
    [loadAccountCommerce],
  );

  const updateProfile = useCallback(async (details = {}) => {
    const updated = await updateProfileRequest(details);
    setUser(updated);
    return updated;
  }, []);

  const updatePassword = useCallback(async (currentPassword, newPassword) => {
    await changePasswordRequest(currentPassword, newPassword, newPassword);
    return true;
  }, []);

  const findOrder = useCallback(
    (id) => {
      const needle = String(id || "").trim().toLowerCase();
      if (!needle) return null;
      return (
        orders.find(
          (order) =>
            String(order.id).toLowerCase() === needle ||
            String(order.tran_id || "").toLowerCase() === needle,
        ) || null
      );
    },
    [orders],
  );

  const verifyOrderPayment = useCallback(
    async (tranId) => {
      if (!requireCustomer()) {
        throw new Error("Sign in to verify this payment.");
      }
      if (!tranId) throw new Error("Missing payment transaction reference.");

      const result = await verifyPayment(tranId, user.id);
      await Promise.allSettled([refreshOrders(user), refreshCart()]);
      return result;
    },
    [refreshCart, refreshOrders, requireCustomer, user],
  );

  const redirectToPayment = useCallback((paymentUrl) => {
    if (!paymentUrl) {
      throw new Error("The payment gateway did not return a checkout URL.");
    }
    window.location.assign(paymentUrl);
  }, []);

  const startPayment = useCallback(
    async (details = {}) => {
      if (!requireCustomer()) {
        throw new Error("Sign in with a customer account to complete checkout.");
      }
      if (!cart.length) {
        throw new Error("Your bag is empty.");
      }

      const address = details.shippingAddress || {};
      const payload = {
        desc: details.desc || `UOMO order · ${cartSummary.totalQuantity || cart.length} pieces`,
        cus_name: String(details.fullName || user.name || "").trim(),
        cus_email: String(details.email || user.email || "").trim().toLowerCase(),
        cus_add1: String(address.street || user.address || "").trim(),
        cus_add2: String(address.apartment || "").trim(),
        cus_city: String(address.city || user.city || "").trim(),
        cus_state: String(address.state || address.city || user.city || "").trim(),
        cus_postcode: String(address.postalCode || user.postalCode || "").trim(),
        cus_phone: String(details.phone || user.phone || "").trim(),
        coupon: coupon || undefined,
        paymentMethod: details.paymentMethod || "Credit / Debit Card",
        deliveryMethod: details.deliveryMethod || shipping,
        shipping: details.deliveryMethod || shipping,
        shippingCost: Number(details.shippingCost ?? shippingCost) || 0,
        tax: Number(details.tax ?? tax) || 0,
        estimatedTax: Number(details.estimatedTax ?? details.tax ?? tax) || 0,
        trxId: String(details.trxId || "").trim() || undefined,
        senderNumber: String(details.senderNumber || "").trim() || undefined,
        shippingAddress: {
          street: String(address.street || user.address || "").trim(),
          apartment: String(address.apartment || "").trim(),
          city: String(address.city || user.city || "").trim(),
          postalCode: String(address.postalCode || user.postalCode || "").trim(),
          country: String(address.country || user.country || "").trim(),
        },
      };

      const result = await createPayment(payload);
      refreshOrders(user).catch(() => {});
      const paymentMethodKey = String(
        result?.order?.paymentMethod || details.paymentMethod || "",
      )
        .trim()
        .toLowerCase();

      if (["cod", "manual_transfer", "demo"].includes(paymentMethodKey)) {
        return result;
      }

      redirectToPayment(result.paymentUrl);
      return result;
    },
    [
      cart.length,
      cartSummary.totalQuantity,
      coupon,
      redirectToPayment,
      refreshOrders,
      requireCustomer,
      shipping,
      shippingCost,
      tax,
      user,
    ],
  );

  const retryPayment = useCallback(
    async (orderId) => {
      if (!requireCustomer()) {
        throw new Error("Sign in to retry payment.");
      }
      const order = orders.find((entry) => String(entry.id) === String(orderId));
      if (!order) throw new Error("Order not found.");

      const address = order.shippingAddress || {};
      const result = await retryOrderPayment(orderId, {
        desc: order.desc || `UOMO order ${order.id}`,
        cus_name: order.fullName || user.name || "",
        cus_email: order.email || user.email || "",
        cus_add1: address.street || user.address || "",
        cus_add2: address.apartment || "",
        cus_city: address.city || user.city || "",
        cus_state: address.city || user.city || "",
        cus_postcode: address.postalCode || user.postalCode || "",
        cus_phone: order.phone || user.phone || "",
        paymentMethod: order.paymentMethod || "Credit / Debit Card",
        deliveryMethod: order.shipping || order.deliveryMethod || "Standard Atelier Delivery",
      });

      refreshOrders(user).catch(() => {});
      redirectToPayment(result.paymentUrl);
      return result;
    },
    [orders, redirectToPayment, refreshOrders, requireCustomer, user],
  );

  const cancelOrder = useCallback(
    async (orderId) => {
      if (!requireCustomer()) throw new Error("Sign in to cancel an order.");
      const updated = await cancelUserOrder(orderId);
      setOrders((current) =>
        current.map((order) => (String(order.id) === String(orderId) ? updated : order)),
      );
      return updated;
    },
    [requireCustomer],
  );

  const reorder = useCallback(
    async (orderId) => {
      if (!requireCustomer()) throw new Error("Sign in to reorder.");
      const result = await reorderOrder(orderId);
      await refreshCart();
      return result;
    },
    [refreshCart, requireCustomer],
  );

  const adminAddProduct = useCallback(
    async (payload) => {
      const created = await createAdminProduct(payload);
      setProducts((current) => [
        created,
        ...current.filter((product) => String(product.id) !== String(created.id)),
      ]);
      await refreshProducts();
      return created;
    },
    [refreshProducts],
  );

  const adminUpdateProduct = useCallback(
    async (id, updates) => {
      await updateAdminProduct(id, updates);
      const refreshed = await refreshProducts();
      return refreshed.find((product) => String(product.id) === String(id)) || null;
    },
    [refreshProducts],
  );

  const adminBulkUpdateProducts = useCallback(
    async (ids, updates) => {
      const targetIds = Array.from(
        new Set(
          (Array.isArray(ids) ? ids : [])
            .map((id) => {
              const product = products.find((entry) => String(entry.id) === String(id));
              return product?.id ? String(product.id) : "";
            })
            .filter(Boolean),
        ),
      );

      const missingIds = (Array.isArray(ids) ? ids : [])
        .map((id) => String(id))
        .filter((id) => !targetIds.includes(id));

      const failures = missingIds.map((id) => ({
        id,
        message: "Product not found in the current catalog.",
      }));
      const chunkSize = 5;
      const chunkResults = [];

      for (let index = 0; index < targetIds.length; index += chunkSize) {
        const chunk = targetIds.slice(index, index + chunkSize);
        const settled = await Promise.allSettled(
          chunk.map((id) => updateAdminProduct(id, updates)),
        );
        settled.forEach((result, resultIndex) => {
          const id = chunk[resultIndex];
          if (result.status === "fulfilled") {
            chunkResults.push({ id, product: result.value });
          } else {
            failures.push({
              id,
              message: getErrorMessage(result.reason, "Product update failed."),
            });
          }
        });
      }

      const refreshed = await refreshProducts();
      if (failures.length) {
        const error = new Error(
          `${failures.length} product${failures.length === 1 ? "" : "s"} could not be updated.`,
        );
        error.failures = failures;
        error.updated = chunkResults;
        throw error;
      }
      return refreshed;
    },
    [products, refreshProducts],
  );

  const adminDeleteProduct = useCallback(
    async (id) => {
      await deleteAdminProduct(id);
      setProducts((current) =>
        current.filter((product) => String(product.id) !== String(id)),
      );
      return true;
    },
    [],
  );

  const adminUpdateOrder = useCallback(
    async (id, updates = {}) => {
      if (updates.status === undefined) return null;
      const updated = await updateAdminOrderStatus(id, updates.status);
      setOrders((current) =>
        current.map((order) => (String(order.id) === String(id) ? updated : order)),
      );
      return updated;
    },
    [],
  );

  const saveStoreSettings = useCallback(async (updates) => {
    const updated = await updateAdminSettings(updates);
    setSettings(updated);
    return updated;
  }, []);

  const loadAdminSettings = useCallback(async () => {
    const currentSettings = await fetchAdminSettings();
    setSettings(currentSettings);
    return currentSettings;
  }, []);

  const value = useMemo(
    () => ({
      products,
      loading,
      categories,
      boutiques,
      settings,
      cart,
      wishlist,
      wishlistProducts,
      wishlistCount: wishlist.length,
      cartCount: Number(cartSummary.totalQuantity) || 0,
      subtotal,
      coupon,
      discount,
      shipping,
      shippingCost,
      tax,
      total,
      user,
      orders,
      commerceError,
      refreshProducts,
      refreshSettings,
      refreshBoutiques,
      refreshOrders,
      refreshCart,
      refreshWishlist: loadWishlist,
      saveStoreSettings,
      loadAdminSettings,
      adminAddProduct,
      adminUpdateProduct,
      adminBulkUpdateProducts,
      adminDeleteProduct,
      adminUpdateOrder,
      addToCart,
      changeQuantity,
      incrementQuantity: (id, size, color) => changeQuantity(id, 1, size, color),
      decrementQuantity: (id, size, color) => changeQuantity(id, -1, size, color),
      removeFromCart,
      applyCoupon,
      setShipping,
      toggleWishlist,
      moveWishlistToCart,
      register,
      login,
      logout,
      updateProfile,
      updatePassword,
      startPayment,
      placeOrder: startPayment,
      verifyOrderPayment,
      retryPayment,
      cancelOrder,
      reorder,
      findOrder,
      googleLogin,
    }),
    [
      products,
      loading,
      categories,
      boutiques,
      settings,
      cart,
      wishlist,
      wishlistProducts,
      cartSummary.totalQuantity,
      subtotal,
      coupon,
      discount,
      shipping,
      shippingCost,
      tax,
      total,
      user,
      orders,
      commerceError,
      refreshProducts,
      refreshSettings,
      refreshBoutiques,
      refreshOrders,
      refreshCart,
      loadWishlist,
      saveStoreSettings,
      loadAdminSettings,
      adminAddProduct,
      adminUpdateProduct,
      adminBulkUpdateProducts,
      adminDeleteProduct,
      adminUpdateOrder,
      addToCart,
      changeQuantity,
      removeFromCart,
      applyCoupon,
      setShipping,
      toggleWishlist,
      moveWishlistToCart,
      register,
      login,
      logout,
      updateProfile,
      updatePassword,
      startPayment,
      verifyOrderPayment,
      retryPayment,
      cancelOrder,
      reorder,
      findOrder,
      googleLogin,
    ],
  );

  return (
    <ShopContext.Provider value={value}>
      {loading ? <Loader /> : children}
    </ShopContext.Provider>
  );
}

export function useShop() {
  const context = useContext(ShopContext);
  if (!context) throw new Error("useShop must be used inside ShopProvider");
  return context;
}
