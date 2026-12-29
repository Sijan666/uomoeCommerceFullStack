import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useLenis } from "lenis/react";
import Header from "./Header";
import Footer from "./Footer";

const RootLayouts = () => {
  const { pathname } = useLocation();
  const lenis = useLenis();
  const isAdminRoute = pathname === "/dashboard" || pathname.startsWith("/dashboard/");

  useEffect(() => {
    if (lenis) {
      lenis.scrollTo(0, { immediate: true, force: true });
    } else {
      window.scrollTo(0, 0);
    }
  }, [lenis, pathname]);

  if (isAdminRoute) return <Outlet />;

  return (
    <>
      <Header />
      <div aria-hidden="true" className="h-[68px] shrink-0 sm:h-[76px] lg:hidden" />
      <Outlet />
      <Footer />
    </>
  );
};

export default RootLayouts;
