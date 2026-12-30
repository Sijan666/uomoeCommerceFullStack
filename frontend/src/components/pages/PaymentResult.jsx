import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  FiAlertTriangle,
  FiCheck,
  FiClock,
  FiRefreshCw,
  FiShoppingBag,
  FiX,
} from "react-icons/fi";
import Button from "../Button";
import Container from "../Container";
import Loader from "../Loader";
import { useShop } from "../../context/ShopContext";
import { getErrorMessage } from "../../services/api";

const money = (value) => `$${Number(value || 0).toFixed(2)}`;

const TRANSACTION_PARAMS = [
  "tran_id",
  "mer_txnid",
  "transaction_id",
  "txn_id",
  "order_id",
  "orderId",
];

const getTransactionReference = (searchParams) => {
  for (const key of TRANSACTION_PARAMS) {
    const value = searchParams.get(key);
    if (value) return value;
  }
  return "";
};

const findMatchingOrder = (orderList = [], transactionReference = "") => {
  const needle = String(transactionReference || "").trim().toLowerCase();
  if (!needle) return null;

  return (
    orderList.find(
      (order) =>
        String(order.tran_id || "").toLowerCase() === needle ||
        String(order.id || "").toLowerCase() === needle,
    ) || null
  );
};

const STATUS_COPY = {
  success: {
    eyebrow: "UOMO Secure Checkout",
    title: "Payment confirmed",
    description: "Your payment has been verified and your order is now with our atelier.",
  },
  failed: {
    eyebrow: "Payment not completed",
    title: "Payment could not be completed",
    description: "No payment was confirmed by the gateway. Your bag is intact, so you can retry securely or return to your bag.",
  },
  cancelled: {
    eyebrow: "Checkout paused",
    title: "Payment was cancelled",
    description: "The hosted checkout was closed before payment. You can retry the order or return to your bag whenever you are ready.",
  },
};

const PaymentResult = ({ status = "success" }) => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    refreshOrders,
    refreshCart,
    verifyOrderPayment,
    retryPayment,
    reorder,
  } = useShop();
  const [phase, setPhase] = useState(status === "success" ? "verifying" : "loading");
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [working, setWorking] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const isSuccess = status === "success";

  useEffect(() => {
    let active = true;
    const transactionReference = getTransactionReference(searchParams);

    const run = async () => {
      if (!transactionReference) {
        setOrder(null);
        setError(
          "Missing payment transaction reference (tran_id). We cannot verify or display an order without the transaction reference returned by the payment gateway.",
        );
        setPhase(isSuccess ? "error" : "ready");
        return;
      }

      if (isSuccess) {
        setPhase("verifying");
        setError("");

        try {
          const verification = await verifyOrderPayment(transactionReference);
          if (!active) return;

          if (!verification.order?.id) {
            setOrder(null);
            throw new Error("The verified payment response did not include an order.");
          }

          setOrder(verification.order);
          setPhase("verified");
        } catch (verificationError) {
          if (!active) return;

          const errorOrder = verificationError?.data?.order;
          const failedStatus = String(errorOrder?.status || "").toLowerCase() === "failed";
          const failedMessage =
            String(verificationError?.message || "").toLowerCase() === "payment failed";
          const isFailedGatewayResult =
            Number(verificationError?.status) === 400 && (failedStatus || failedMessage);

          if (isFailedGatewayResult) {
            try {
              const latestOrders = await refreshOrders();
              if (!active) return;
              setOrder(findMatchingOrder(latestOrders, transactionReference));
            } catch {
              if (active) setOrder(null);
            }
            setError("");
            setPhase("failed");
            return;
          }

          setOrder(null);
          setError(
            getErrorMessage(
              verificationError,
              "We could not verify this payment yet. Please check again in a moment.",
            ),
          );
          setPhase("error");
        }
        return;
      }

      setPhase("loading");
      setError("");
      try {
        const latestOrders = await refreshOrders();
        if (!active) return;
        const matchedOrder = findMatchingOrder(latestOrders, transactionReference);
        setOrder(matchedOrder);
        if (!matchedOrder) {
          setError(
            "No order matches the transaction reference returned by the payment gateway.",
          );
        }
      } catch (lookupError) {
        if (!active) return;
        setOrder(null);
        setError(
          getErrorMessage(
            lookupError,
            "We could not load the status of this payment transaction.",
          ),
        );
      } finally {
        if (active) setPhase("ready");
      }
    };

    run();
    return () => {
      active = false;
    };
  }, [
    attempt,
    isSuccess,
    refreshOrders,
    searchParams,
    status,
    verifyOrderPayment,
  ]);

  useEffect(() => {
    if (!isSuccess) refreshCart().catch(() => {});
  }, [isSuccess, refreshCart]);

  const handleRetryPayment = async () => {
    if (!order?.id || working) return;
    setActionError("");
    setWorking(true);
    try {
      await retryPayment(order.id);
    } catch (retryError) {
      setWorking(false);
      setActionError(
        getErrorMessage(retryError, "We could not restart payment for this order."),
      );
    }
  };

  const handleReorder = async () => {
    if (!order?.id || working) return;
    setActionError("");
    setWorking(true);
    try {
      await reorder(order.id);
      navigate("/cart");
    } catch (reorderError) {
      setWorking(false);
      setActionError(
        getErrorMessage(reorderError, "We could not move this order back into your bag."),
      );
    }
  };

  const showVerifiedSuccess = isSuccess && phase === "verified";
  const showSuccessError = isSuccess && phase === "error";
  const isFailedResult = isSuccess && phase === "failed";
  const effectiveStatus = isFailedResult ? "failed" : status;
  const copy = STATUS_COPY[effectiveStatus] || STATUS_COPY.success;
  const showIncomplete = !isSuccess || isFailedResult;
  const paymentMethodKey = String(order?.paymentMethod || "").trim().toLowerCase();
  const isCodOrder = paymentMethodKey === "cod";
  const isManualTransferOrder = paymentMethodKey === "manual_transfer";
  const isOfflineOrder = isCodOrder || isManualTransferOrder;
  const isDemoOrder = paymentMethodKey === "demo";

  if (phase === "loading" || phase === "verifying") {
    return <Loader />;
  }

  const icon = showVerifiedSuccess ? (
    <FiCheck aria-hidden="true" />
  ) : showSuccessError ? (
    <FiClock aria-hidden="true" />
  ) : effectiveStatus === "cancelled" ? (
    <FiX aria-hidden="true" />
  ) : (
    <FiAlertTriangle aria-hidden="true" />
  );

  const title = showVerifiedSuccess
    ? isCodOrder
      ? "Order confirmed"
      : isManualTransferOrder
        ? "Transfer details received"
        : STATUS_COPY.success.title
    : showSuccessError
      ? "We could not verify your payment yet"
      : copy.title;
  const description = showVerifiedSuccess
    ? isCodOrder
      ? "Your order is confirmed. Please have the order total ready to pay in cash when your delivery arrives."
      : isManualTransferOrder
        ? "Your transfer details are saved and pending concierge verification. We will confirm your order once the TrxID is verified."
        : copy.description
    : showSuccessError
      ? "Your payment may still be processing. Check the status again without paying twice."
      : copy.description;
  const eyebrow = showVerifiedSuccess
    ? isOfflineOrder
      ? "UOMO Atelier · Order confirmed"
      : STATUS_COPY.success.eyebrow
    : showSuccessError
      ? "Payment verification pending"
      : copy.eyebrow;

  const orderId = order?.id || "";
  const orderEmail = order?.email || "";

  return (
    <main className="min-w-0 overflow-x-clip bg-[#F8F9FA] text-[#171512]">
      <header className="border-b border-[#E6E1D8] bg-[#F7F5F2] py-8 sm:py-12">
        <Container>
          <div className="mx-auto max-w-2xl text-center">
            <span
              className={`mx-auto flex h-12 w-12 items-center justify-center rounded-full border text-lg ${
                showVerifiedSuccess
                  ? "border-[#171512] bg-[#171512] text-white"
                  : "border-[#DCD7CF] bg-white text-[#C32929]"
              }`}
            >
              {icon}
            </span>
            <p className="mt-4 text-[10px] font-medium uppercase tracking-[0.22em] text-[#C32929]">
              {eyebrow}
            </p>
            <h1 className="mt-1.5 text-2xl font-medium tracking-tight sm:text-3xl">
              {title}
            </h1>
            <p className="mx-auto mt-2 max-w-lg text-xs leading-relaxed text-[#756F66]">
              {description}
            </p>
          </div>
        </Container>
      </header>

      <Container className="max-w-3xl py-8 sm:py-12">
        <section className="rounded-2xl border border-[#E6E1D8] bg-white p-5 sm:p-8">
          {(showSuccessError || (showIncomplete && error)) && error ? (
            <p
              role="alert"
              className="border border-[#E8C9C9] bg-[#FFF8F7] px-3.5 py-3 text-xs leading-relaxed text-[#9F1D2B]"
            >
              {error}
            </p>
          ) : null}

          {showVerifiedSuccess && order ? (
            <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-3">
              <div>
                <p className="text-[10px] uppercase tracking-[0.14em] text-[#756F66]">
                  Order reference
                </p>
                <p className="mt-1 break-all font-medium">{orderId}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-[0.14em] text-[#756F66]">
                  {isOfflineOrder ? "Order total" : "Amount paid"}
                </p>
                <p className="mt-1 font-medium">{money(order.total)}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-[0.14em] text-[#756F66]">
                  Payment status
                </p>
                <p className="mt-1 font-medium">
                  {isCodOrder
                    ? "Pending · pay on delivery"
                    : isManualTransferOrder
                      ? "Verification pending"
                      : "Paid"}
                </p>
              </div>
              {isManualTransferOrder && order.trxId ? (
                <div className="sm:col-span-3">
                  <p className="text-[10px] uppercase tracking-[0.14em] text-[#756F66]">
                    Transfer TrxID
                  </p>
                  <p className="mt-1 break-all font-medium">{order.trxId}</p>
                </div>
              ) : null}
            </div>
          ) : null}

          {showIncomplete && order ? (
            <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
              <div>
                <p className="text-[10px] uppercase tracking-[0.14em] text-[#756F66]">
                  Order reference
                </p>
                <p className="mt-1 break-all font-medium">{orderId}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-[0.14em] text-[#756F66]">
                  Order amount
                </p>
                <p className="mt-1 font-medium">{money(order.total)}</p>
              </div>
            </div>
          ) : null}

          {!showVerifiedSuccess && !showSuccessError && !order ? (
            <p className="text-center text-xs leading-relaxed text-[#756F66]">
              Your checkout session has ended. You can review your bag or return to the archive.
            </p>
          ) : null}

          {actionError ? (
            <p
              role="alert"
              className="mt-5 border border-[#E8C9C9] bg-[#FFF8F7] px-3.5 py-3 text-xs leading-relaxed text-[#9F1D2B]"
            >
              {actionError}
            </p>
          ) : null}

          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap">
            {showVerifiedSuccess && orderId ? (
              <>
                <Link
                  to={`/receivedOrder?orderId=${encodeURIComponent(orderId)}`}
                  className="inline-flex items-center justify-center rounded-full bg-[#171512] px-6 py-3.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-white transition-colors hover:bg-[#C32929]"
                >
                  View order confirmation
                </Link>
                <Link
                  to={`/tracking?orderId=${encodeURIComponent(orderId)}&email=${encodeURIComponent(orderEmail)}`}
                  className="inline-flex items-center justify-center rounded-full border border-[#DCD7CF] px-6 py-3.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#171512] transition-colors hover:border-[#171512]"
                >
                  Track this order
                </Link>
              </>
            ) : null}

            {showSuccessError ? (
              <>
                <Button
                  type="button"
                  disabled={working}
                  btnText={
                    <>
                      <FiRefreshCw aria-hidden="true" />
                      Check payment status again
                    </>
                  }
                  onClick={() => setAttempt((current) => current + 1)}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#171512] px-6 py-3.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-white transition-colors hover:bg-[#C32929] disabled:opacity-60"
                />
                <Link
                  to="/cart"
                  className="inline-flex items-center justify-center rounded-full border border-[#DCD7CF] px-6 py-3.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#171512] transition-colors hover:border-[#171512]"
                >
                  Return to bag
                </Link>
              </>
            ) : null}

            {showIncomplete && orderId && !isDemoOrder ? (
              <Button
                type="button"
                disabled={working}
                btnText={
                  working ? (
                    "Starting secure checkout…"
                  ) : (
                    <>
                      <FiRefreshCw aria-hidden="true" />
                      Retry payment
                    </>
                  )
                }
                onClick={handleRetryPayment}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#171512] px-6 py-3.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-white transition-colors hover:bg-[#C32929] disabled:opacity-60"
              />
            ) : null}

            {showIncomplete && orderId ? (
              <Button
                type="button"
                disabled={working}
                btnText={
                  <>
                    <FiShoppingBag aria-hidden="true" />
                    Move to bag
                  </>
                }
                onClick={handleReorder}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-[#DCD7CF] px-6 py-3.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#171512] transition-colors hover:border-[#171512] disabled:opacity-60"
              />
            ) : null}

            {showIncomplete && !orderId ? (
              <>
                <Link
                  to="/cart"
                  className="inline-flex items-center justify-center rounded-full bg-[#171512] px-6 py-3.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-white transition-colors hover:bg-[#C32929]"
                >
                  Return to bag
                </Link>
                <Link
                  to="/shop"
                  className="inline-flex items-center justify-center rounded-full border border-[#DCD7CF] px-6 py-3.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#171512] transition-colors hover:border-[#171512]"
                >
                  Explore the archive
                </Link>
              </>
            ) : null}

            {showVerifiedSuccess ? (
              <Link
                to="/shop"
                className="inline-flex items-center justify-center rounded-full px-5 py-3.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#57524B] underline underline-offset-4 transition-colors hover:text-[#171512]"
              >
                Continue exploring
              </Link>
            ) : null}
          </div>
        </section>
      </Container>
    </main>
  );
};

export default PaymentResult;
