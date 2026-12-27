import React, { Suspense, lazy } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { ReactLenis } from "lenis/react";
import "lenis/dist/lenis.css";

import RootLayouts from "./components/layouts/RootLayouts";
import Loader from "./components/Loader";
import Maintenance from "./components/pages/Maintenance";
import AccessRestricted from "./components/pages/AccessRestricted";
import { useShop } from "./context/ShopContext";

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, errorMessage: error.message };
  }
  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught:", error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F8F9FA]">
          <div className="bg-white p-8 rounded-lg shadow">
            <h2 className="text-[#C32929] mb-4">Something went wrong</h2>
            <p className="text-[#57524B] mb-6">{this.state.errorMessage}</p>
            <button
              onClick={() => window.location.reload()}
              className="btn bg-[#171512] text-white px-4 py-2 rounded"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const Home = lazy(() => import("./components/pages/Home"));
const Error = lazy(() => import("./components/pages/Error"));
const Blog = lazy(() => import("./components/pages/Blog"));
const BlogPost = lazy(() => import("./components/pages/BlogPost"));
const FAQ = lazy(() => import("./components/pages/FAQ"));
const Shop = lazy(() => import("./components/pages/Shop"));
const ContactUs = lazy(() => import("./components/pages/ContactUs"));
const About = lazy(() => import("./components/pages/About"));
const Locator = lazy(() => import("./components/pages/Locator"));
const TermsAndCondition = lazy(() => import("./components/pages/TermsAndCondition"));
const BlogList = lazy(() => import("./components/pages/BlogList"));
const ComingSoon = lazy(() => import("./components/pages/ComingSoon"));
const Cart = lazy(() => import("./components/pages/Cart"));
const Checkout = lazy(() => import("./components/pages/Checkout"));
const Wishlist = lazy(() => import("./components/pages/Wishlist"));
const ReceivedOrder = lazy(() => import("./components/pages/ReceivedOrder"));
const Login = lazy(() => import("./components/pages/Login"));
const Register = lazy(() => import("./components/pages/Register"));
const VerifyEmail = lazy(() => import("./components/pages/VerifyEmail"));
const ForgotPassword = lazy(() => import("./components/pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./components/pages/ResetPassword"));
const Profile = lazy(() => import("./components/pages/Profile"));
const Tracking = lazy(() => import("./components/pages/Tracking"));
const Dashboard = lazy(() => import("./components/pages/Dashboard"));
const ProductDetails = lazy(() => import("./components/pages/ProductDetails"));
const PaymentResult = lazy(() => import("./components/pages/PaymentResult"));

function App() {
  const { user: currentUser, settings } = useShop();
  const location = useLocation();
  const isAdmin = currentUser?.backendRole === "admin";
  const pathname = location.pathname;
  const isDashboardRoute = pathname === "/dashboard" || pathname.startsWith("/dashboard/");
  const isPaymentReturnRoute =
    pathname === "/checkout/success" ||
    pathname === "/checkout/failed" ||
    pathname === "/checkout/cancel";
  const isAlwaysAllowedRoute =
    pathname === "/login" ||
    pathname === "/register" ||
    pathname === "/verify-email" ||
    pathname.startsWith("/verify/") ||
    pathname === "/forgot-password" ||
    pathname.startsWith("/reset-password") ||
    isDashboardRoute ||
    isPaymentReturnRoute;
  const showMaintenance =
    Boolean(settings.maintenanceMode) && !isAdmin && !isAlwaysAllowedRoute;

  return (
    <ReactLenis root options={{ lerp: 0.1, duration: 1.5, smoothWheel: true }}>
      <Suspense fallback={<Loader />}>
        {showMaintenance ? (
          <Maintenance />
        ) : (
          <ErrorBoundary>
            <Routes>
            <Route path="/" element={<RootLayouts />}>
              <Route index element={<Home />} />
              <Route path="/blog" element={<Blog />} />
              <Route path="/blog/:slug" element={<BlogPost />} />
              <Route path="/shop" element={<Shop />} />
              <Route path="/product" element={<ProductDetails />} />
              <Route path="/product/:slug" element={<ProductDetails />} />
              <Route path="/contact" element={<ContactUs />} />
              <Route path="/about" element={<About />} />
              <Route path="/shopList" element={<Shop />} />
              <Route path="/locator" element={<Locator />} />
              <Route path="/terms" element={<TermsAndCondition />} />
              <Route path="/faq" element={<FAQ />} />
              <Route path="/blogList" element={<BlogList />} />
              <Route path="/comingSoon" element={<ComingSoon />} />
              <Route path="/cart" element={<Cart />} />
              <Route path="/checkout" element={<Checkout />} />
              <Route path="/checkout/success" element={<PaymentResult status="success" />} />
              <Route path="/checkout/failed" element={<PaymentResult status="failed" />} />
              <Route path="/checkout/cancel" element={<PaymentResult status="cancelled" />} />
              <Route path="/wishlist" element={<Wishlist />} />
              <Route path="/shipping" element={<Navigate replace to="/checkout" />} />
              <Route path="/receivedOrder" element={<ReceivedOrder />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/verify-email" element={<VerifyEmail />} />
              <Route path="/verify/:token" element={<VerifyEmail />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password/:token" element={<ResetPassword />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/tracking" element={<Tracking />} />
            </Route>
            <Route path="/dashboard" element={isAdmin ? <Dashboard /> : <AccessRestricted />} />
            <Route path="*" element={<Error />} />
          </Routes>
          </ErrorBoundary>
        )}
      </Suspense>
    </ReactLenis>
  );
}

export default App;
