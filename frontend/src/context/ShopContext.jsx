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
  const cartQueueRef = useRef(Promise.resolve());
  const wishlistQueueRef = useRef(Promise.resolve());
  const sessionVersionRef = useRef(0);

  const subtotal = Number(cartSummary.subtotal) || 0;
  const discount = Number(couponDetails?.discount) || 0;
  const shippingThreshold = Number(settings.freeShippingThreshold) || 150;
  const shippingCost =
    shipping === "Standard Atelier Delivery" || shipping === "Free"
      ? subtotal >= shippingThreshold
        ? 0
        : 10
      : shipping === "Global Express Courier" || shipping === "Express Courier"
        ? subtotal >= 250
          ? 0
          : 15
        : shipping === "Private Same-Day Concierge" ||
            shipping === "Same-Day Concierge"
          ? 25
          : 0;
  const total = Math.max(0, subtotal - discount + shippingCost);
  const wishlist = useMemo(
    () => mapWishlist(wishlistProducts).ids,
    [wishlistProducts],
  );

  const redirectToLogin = useCallback(() => {
    const from = `${location.pathname}${location.search}`;
    navigate("/login", { state: { from } });
  }, [location.pathname, location.search, navigate]);

  const applyCartState = useCallback((data) => {
    setCart(data.items);
    setCartSummary(data.summary);
  }, []);

  const clearCoupon = useCallback(() => {
    setCoupon(null);
    setCouponDetails(null);
  }, []);

  const clearCommerceState = useCallback(() => {
    setCart([]);
    setCartSummary(EMPTY_CART_SUMMARY);
    setWishlistProducts([]);
    setOrders([]);
    clearCoupon();
  }, [clearCoupon]);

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
    setWishlistProducts(items);
    return mapWishlist(items);
  }, []);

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
            setWishlistProducts(wishlistResult.value);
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
  }, [applyCartState, clearCommerceState]);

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
        setCart([]);
        setCartSummary(EMPTY_CART_SUMMARY);
      }

      if (wishlistResult.status === "fulfilled") {
        setWishlistProducts(wishlistResult.value);
      } else {
        setWishlistProducts([]);
      }

      if (ordersResult.status === "fulfilled") {
        setOrders(ordersResult.value);
      } else {
        setOrders([]);
      }
    },
    [applyCartState, clearCommerceState],
  );

  const runCartMutation = useCallback(
    (operation, { clearPromo = true } = {}) => {
      const task = cartQueueRef.current
        .catch(() => {})
        .then(async () => {
          if (!user || !isCustomerAccount(user)) {
            throw new Error("Sign in with a customer account to manage your bag.");
          }

          const result = await operation(user);
          const nextCart = await fetchCart(user.id);
          applyCartState(nextCart);
          if (clearPromo) clearCoupon();
          return result;
        });

      cartQueueRef.current = task.catch(() => {});
      return task;
    },
    [applyCartState, clearCoupon, user],
  );

  const refreshCart = useCallback(async () => {
    if (!user || !isCustomerAccount(user) || !getToken()) {
      setCart([]);
      setCartSummary(EMPTY_CART_SUMMARY);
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

      try {
        await runCartMutation(() => addCartItem(productId, quantity));
        return true;
      } catch (error) {
        throw error;
      }
    },
    [requireCustomer, runCartMutation],
  );

  const changeQuantity = useCallback(
    async (id, delta, size, color) => {
      if (!requireCustomer()) return false;

      const row = cart.find(
        (item) =>
          String(item.id) === String(id) &&
          (size == null || item.size === size) &&
          (color == null || item.color === color),
      ) || cart.find((item) => String(item.id) === String(id));

      if (!row?.cartId) return false;

      const amount = Math.abs(Number(delta) || 1);
      const type = Number(delta) >= 0 ? "plus" : "minus";

      try {
        await runCartMutation(() => updateCartQuantity(row.cartId, type, amount));
        return true;
      } catch (error) {
        console.error(getErrorMessage(error, "Could not update bag quantity."));
        return false;
      }
    },
    [cart, requireCustomer, runCartMutation],
  );

  const removeFromCart = useCallback(
    async (id, size, color) => {
      if (!requireCustomer()) return false;

      const row = cart.find(
        (item) =>
          String(item.id) === String(id) &&
          (size == null || item.size === size) &&
          (color == null || item.color === color),
      ) || cart.find((item) => String(item.id) === String(id));

      if (!row?.cartId) return false;

      try {
        await runCartMutation(() => removeCartItem(row.cartId));
        return true;
      } catch (error) {
        console.error(getErrorMessage(error, "Could not remove item from bag."));
        return false;
      }
    },
    [cart, requireCustomer, runCartMutation],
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

  const updateWishlistState = useCallback((items) => {
    setWishlistProducts(items);
    return mapWishlist(items);
  }, []);

  const runWishlistMutation = useCallback(
    (operation) => {
      const task = wishlistQueueRef.current
        .catch(() => {})
        .then(async () => {
          if (!user || !isCustomerAccount(user)) {
            throw new Error("Sign in with a customer account to save pieces.");
          }
          const items = await operation();
          return updateWishlistState(items);
        });

      wishlistQueueRef.current = task.catch(() => {});
      return task;
    },
    [updateWishlistState, user],
  );

  const toggleWishlist = useCallback(
    async (productId) => {
      if (!requireCustomer() || !productId) return false;

      const alreadySaved = wishlistProducts.some(
        (product) => String(product.id) === String(productId),
      );

      try {
        await runWishlistMutation(() =>
          alreadySaved
            ? removeWishlistItem(productId)
            : addWishlistItem(productId),
        );
        return true;
      } catch (error) {
        console.error(getErrorMessage(error, "Could not update your wishlist."));
        return false;
      }
    },
    [requireCustomer, runWishlistMutation, wishlistProducts],
  );

  const moveWishlistToCart = useCallback(
    async (productId) => {
      if (!requireCustomer()) return false;

      const product =
        wishlistProducts.find((entry) => String(entry.id) === String(productId)) ||
        products.find((entry) => String(entry.id) === String(productId));

      if (!product) return false;

      try {
        await addToCart(product, { quantity: 1 });
        await runWishlistMutation(() => removeWishlistItem(productId));
        return true;
      } catch (error) {
        console.error(getErrorMessage(error, "Could not move the piece to your bag."));
        return false;
      }
    },
    [
      addToCart,
      products,
      requireCustomer,
      runWishlistMutation,
      wishlistProducts,
    ],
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
        shippingCost: Number(details.shippingCost ?? shippingCost) || 0,
        tax: 0,
        shippingAddress: {
          street: String(address.street || user.address || "").trim(),
          apartment: String(address.apartment || "").trim(),
          city: String(address.city || user.city || "").trim(),
          postalCode: String(address.postalCode || user.postalCode || "").trim(),
          country: String(address.country || user.country || "").trim(),
        },
      };

      const result = await createPayment(payload);
      try {
        await refreshOrders(user);
      } catch {
        // Payment redirect should not be blocked by order list refresh.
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
      shippingCost,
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
      });

      try {
        await refreshOrders(user);
      } catch {
        // Payment redirect should not be blocked by order list refresh.
      }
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
      const targets = ids
        .map((id) => products.find((product) => String(product.id) === String(id)))
        .filter(Boolean);

      await Promise.all(
        targets.map((product) => updateAdminProduct(product.id, updates)),
      );
      return refreshProducts();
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
      total,
      user,
      orders,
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
      total,
      user,
      orders,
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
