import { useEffect, useMemo, useState } from "react";
import {
  FiAlertTriangle,
  FiCheck,
  FiChevronDown,
  FiEdit2,
  FiMail,
  FiPlus,
  FiRefreshCw,
  FiSearch,
  FiTag,
  FiTrash2,
  FiUsers,
  FiZap,
} from "react-icons/fi";
import Button from "../Button";
import {
  Badge,
  Card,
  ConfirmDialog,
  Drawer,
  EmptyState,
  PageHeader,
  ToggleSwitch,
  buttonStyles,
  inputClass,
  labelClass,
  selectClass,
  textareaClass,
} from "./DashboardUi";
import {
  createAdminCoupon,
  deleteAdminCoupon,
  fetchAdminCoupons,
  fetchAdminSettings,
  fetchNewsletterSubscribers,
  updateAdminCoupon,
  updateAdminCouponStatus,
  updateAdminSettings,
} from "../../services/adminApi";
import { getErrorMessage } from "../../services/api";
import { formatDate, formatMoney, relativeTime } from "./dashboardUtils";

const EMPTY_PROMO = {
  code: "",
  type: "percent",
  value: "10",
  minSpend: "0",
  expiry: "",
  active: true,
};

const EMPTY_FLASH = {
  enabled: false,
  badge: "",
  title: "",
  message: "",
  endsAt: "",
};

const flashFromSettings = (settings = {}) => ({
  enabled: Boolean(settings.flashSaleEnabled),
  badge: settings.flashSaleBadge || "",
  title: settings.flashSaleTitle || "",
  message: settings.flashSaleMessage || "",
  endsAt: settings.flashSaleEndsAt || "",
});

const toDateTimeLocal = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
};

const MarketingPromos = () => {
  const [promos, setPromos] = useState([]);
  const [couponsLoading, setCouponsLoading] = useState(true);
  const [couponsError, setCouponsError] = useState("");
  const [flash, setFlash] = useState({ ...EMPTY_FLASH });
  const [flashLoading, setFlashLoading] = useState(true);
  const [flashError, setFlashError] = useState("");
  const [savingFlash, setSavingFlash] = useState(false);
  const [subscribers, setSubscribers] = useState([]);
  const [subscribersError, setSubscribersError] = useState("");
  const [promoDrawerOpen, setPromoDrawerOpen] = useState(false);
  const [editingPromo, setEditingPromo] = useState(null);
  const [promoForm, setPromoForm] = useState(EMPTY_PROMO);
  const [promoErrors, setPromoErrors] = useState({});
  const [promoSubmitError, setPromoSubmitError] = useState("");
  const [submittingPromo, setSubmittingPromo] = useState(false);
  const [pendingPromoId, setPendingPromoId] = useState("");
  const [deletePromo, setDeletePromo] = useState(null);
  const [deletingPromo, setDeletingPromo] = useState(false);
  const [subscriberSearch, setSubscriberSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      const [couponsResult, settingsResult, newsletterResult] = await Promise.allSettled([
        fetchAdminCoupons(),
        fetchAdminSettings(),
        fetchNewsletterSubscribers(),
      ]);
      if (!active) return;

      if (couponsResult.status === "fulfilled") {
        setPromos(couponsResult.value.filter(Boolean));
      } else {
        setCouponsError(getErrorMessage(couponsResult.reason, "Unable to load promo codes."));
      }
      setCouponsLoading(false);

      if (settingsResult.status === "fulfilled") {
        setFlash(flashFromSettings(settingsResult.value));
      } else {
        setFlashError(getErrorMessage(settingsResult.reason, "Unable to load flash banner."));
      }
      setFlashLoading(false);

      if (newsletterResult.status === "fulfilled") {
        setSubscribers(newsletterResult.value);
      } else {
        setSubscribersError(
          getErrorMessage(newsletterResult.reason, "Unable to load newsletter subscribers."),
        );
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(""), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const reloadCoupons = async () => {
    setCouponsLoading(true);
    setCouponsError("");
    try {
      const data = await fetchAdminCoupons();
      setPromos(data.filter(Boolean));
    } catch (error) {
      setCouponsError(getErrorMessage(error, "Unable to load promo codes."));
    } finally {
      setCouponsLoading(false);
    }
  };

  const reloadFlash = async () => {
    setFlashLoading(true);
    setFlashError("");
    try {
      const settings = await fetchAdminSettings();
      setFlash(flashFromSettings(settings));
    } catch (error) {
      setFlashError(getErrorMessage(error, "Unable to load flash banner."));
    } finally {
      setFlashLoading(false);
    }
  };

  const subscriberList = useMemo(() => {
    const source = Array.isArray(subscribers) ? subscribers : [];
    return source
      .map((entry) => {
        if (typeof entry === "string") {
          return { email: entry.trim(), joinedAt: null, key: entry.trim().toLowerCase() };
        }
        if (entry && typeof entry === "object") {
          const email = String(entry.email || "").trim();
          return {
            email,
            joinedAt: entry.joinedAt || entry.createdAt || null,
            key: email.toLowerCase(),
          };
        }
        return null;
      })
      .filter((entry) => entry && entry.email)
      .reverse();
  }, [subscribers]);

  const filteredSubscribers = useMemo(() => {
    const needle = subscriberSearch.trim().toLowerCase();
    if (!needle) return subscriberList;
    return subscriberList.filter((subscriber) => subscriber.email.toLowerCase().includes(needle));
  }, [subscriberList, subscriberSearch]);

  const activePromos = promos.filter((promo) => promo.status === "active").length;

  const openCreatePromo = () => {
    setEditingPromo(null);
    setPromoForm({ ...EMPTY_PROMO });
    setPromoErrors({});
    setPromoSubmitError("");
    setPromoDrawerOpen(true);
  };

  const openEditPromo = (promo) => {
    setEditingPromo(promo);
    setPromoForm({
      code: promo.code || "",
      type: promo.couponType === "percent" ? "percent" : "fixed",
      value: String(promo.couponAmount ?? ""),
      minSpend: String(promo.minimumAmount ?? 0),
      expiry: promo.expiry || "",
      active: promo.status === "active",
    });
    setPromoErrors({});
    setPromoSubmitError("");
    setPromoDrawerOpen(true);
  };

  const closePromoDrawer = () => {
    if (submittingPromo) return;
    setPromoDrawerOpen(false);
    setEditingPromo(null);
    setPromoErrors({});
    setPromoSubmitError("");
  };

  const updatePromoField = (field, value) => {
    setPromoForm((current) => ({ ...current, [field]: value }));
    if (promoErrors[field]) setPromoErrors((current) => ({ ...current, [field]: undefined }));
  };

  const validatePromo = () => {
    const nextErrors = {};
    const code = promoForm.code.trim().toUpperCase();
    if (!code) nextErrors.code = "Promo code is required.";
    const duplicate = promos.some(
      (promo) =>
        String(promo.code || "").toUpperCase() === code &&
        (!editingPromo || promo.id !== editingPromo.id),
    );
    if (code && duplicate) nextErrors.code = "That promo code already exists.";
    const value = Number(promoForm.value);
    if (!Number.isFinite(value) || value <= 0) {
      nextErrors.value = "Enter a value greater than zero.";
    } else if (promoForm.type === "percent" && value >= 100) {
      nextErrors.value = "Percentage must be less than 100.";
    }
    const minSpend = Number(promoForm.minSpend);
    if (!Number.isFinite(minSpend) || minSpend < 0) {
      nextErrors.minSpend = "Minimum spend must be zero or more.";
    }
    if (promoForm.expiry) {
      const expiryDate = new Date(`${promoForm.expiry}T23:59:59`);
      if (Number.isNaN(expiryDate.getTime())) {
        nextErrors.expiry = "Choose a valid expiry date.";
      }
    }
    return nextErrors;
  };

  const handlePromoSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = validatePromo();
    setPromoErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const payload = {
      code: promoForm.code.trim().toUpperCase(),
      couponType: promoForm.type,
      couponAmount: Number(promoForm.value),
      minimumAmount: Number(promoForm.minSpend) || 0,
      expiryDate: promoForm.expiry
        ? new Date(`${promoForm.expiry}T23:59:59`).toISOString()
        : null,
      status: promoForm.active ? "active" : "deactive",
    };

    setSubmittingPromo(true);
    setPromoSubmitError("");
    setActionError("");
    try {
      if (editingPromo) {
        const updated = await updateAdminCoupon(editingPromo.id, payload);
        setPromos((current) =>
          current.map((promo) =>
            promo.id === editingPromo.id ? { ...promo, ...updated, code: updated.code || payload.code } : promo,
          ),
        );
        setNotice(`${updated.code || payload.code} updated.`);
      } else {
        const created = await createAdminCoupon(payload);
        if (created?.id) {
          setPromos((current) => [created, ...current]);
        } else {
          await reloadCoupons();
        }
        setNotice(`${created?.code || payload.code} created.`);
      }
      setPromoDrawerOpen(false);
      setEditingPromo(null);
      setPromoErrors({});
    } catch (error) {
      setPromoSubmitError(getErrorMessage(error, "Unable to save promo code."));
    } finally {
      setSubmittingPromo(false);
    }
  };

  const togglePromoActive = async (promo) => {
    const nextStatus = promo.status === "active" ? "deactive" : "active";
    setPendingPromoId(promo.id);
    setActionError("");
    try {
      const updated = await updateAdminCouponStatus(promo.id, nextStatus);
      setPromos((current) =>
        current.map((entry) =>
          entry.id === promo.id
            ? { ...entry, ...updated, status: updated.status || nextStatus }
            : entry,
        ),
      );
      setNotice(`${promo.code} ${nextStatus === "active" ? "activated" : "paused"}.`);
    } catch (error) {
      setActionError(getErrorMessage(error, `Unable to update ${promo.code}.`));
    } finally {
      setPendingPromoId("");
    }
  };

  const confirmDeletePromo = async () => {
    if (!deletePromo || deletingPromo) return;
    setDeletingPromo(true);
    setActionError("");
    try {
      await deleteAdminCoupon(deletePromo.id);
      setPromos((current) => current.filter((promo) => promo.id !== deletePromo.id));
      setNotice(`${deletePromo.code} deleted.`);
      setDeletePromo(null);
    } catch (error) {
      setActionError(getErrorMessage(error, `Unable to delete ${deletePromo.code}.`));
    } finally {
      setDeletingPromo(false);
    }
  };

  const updateFlash = (field, value) => {
    setFlash((current) => ({ ...current, [field]: value }));
    if (flashError) setFlashError("");
  };

  const saveFlashSettings = async (nextFlash = flash, successMessage) => {
    setSavingFlash(true);
    setFlashError("");
    setActionError("");
    try {
      const updated = await updateAdminSettings({
        flashSaleEnabled: Boolean(nextFlash.enabled),
        flashSaleBadge: nextFlash.badge || "",
        flashSaleTitle: nextFlash.title || "",
        flashSaleMessage: nextFlash.message || "",
        flashSaleEndsAt: nextFlash.endsAt || null,
      });
      setFlash(flashFromSettings(updated));
      setNotice(
        successMessage ||
          (nextFlash.enabled ? "Flash banner published." : "Flash banner saved as hidden."),
      );
    } catch (error) {
      setFlashError(getErrorMessage(error, "Unable to save flash banner."));
    } finally {
      setSavingFlash(false);
    }
  };

  const saveFlash = () => {
    saveFlashSettings(flash);
  };

  const clearFlash = () => {
    const cleared = { ...EMPTY_FLASH };
    setFlash(cleared);
    saveFlashSettings(cleared, "Flash banner cleared.");
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        eyebrow="Campaigns"
        title="Marketing & Promotions"
        description="Launch promo codes, control the storefront flash banner and keep an eye on your newsletter audience."
        actions={
          <>
            <Badge tone="neutral" className="h-8 px-3">
              {activePromos} active promos
            </Badge>
            <Button
              type="button"
              onClick={openCreatePromo}
              className={buttonStyles.primary}
              btnText={
                <>
                  <FiPlus className="h-4 w-4" />
                  New promo
                </>
              }
            />
          </>
        }
      />

      {notice ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs font-medium text-emerald-800"
        >
          <FiCheck className="h-4 w-4 shrink-0" />
          <span className="break-words">{notice}</span>
        </div>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-medium text-red-700"
        >
          <FiAlertTriangle className="h-4 w-4 shrink-0" />
          <span className="break-words">{actionError}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <Card className="p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#756F66]">
                Active promo codes
              </p>
              <p className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-[#171512]">
                {activePromos}
              </p>
              <p className="mt-1 text-[11px] text-[#756F66]">{promos.length} total codes</p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F7F5F2] text-[#171512]">
              <FiTag className="h-[18px] w-[18px]" />
            </span>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#756F66]">
                Newsletter reach
              </p>
              <p className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-[#171512]">
                {subscriberList.length}
              </p>
              <p className="mt-1 text-[11px] text-[#756F66]">subscribed emails</p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F7F5F2] text-[#171512]">
              <FiMail className="h-[18px] w-[18px]" />
            </span>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#756F66]">
                Flash banner
              </p>
              <p className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-[#171512]">
                {flash.enabled ? "Live" : "Hidden"}
              </p>
              <p className="mt-1 truncate text-[11px] text-[#756F66]">
                {flash.endsAt ? `Ends ${formatDate(flash.endsAt)}` : "No end date"}
              </p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F7F5F2] text-[#171512]">
              <FiZap className="h-[18px] w-[18px]" />
            </span>
          </div>
        </Card>
      </div>

      <Card className="min-w-0 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#756F66]">
              Storefront takeover
            </p>
            <h2 className="mt-1.5 text-base font-semibold text-[#171512]">
              Flash sale banner
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#756F66]">
              {flash.enabled ? "Visible" : "Hidden"}
            </span>
            <ToggleSwitch
              checked={Boolean(flash.enabled)}
              label="Toggle flash sale banner"
              onChange={() => updateFlash("enabled", !flash.enabled)}
            />
          </div>
        </div>

        {flashError ? (
          <div
            role="alert"
            className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-medium text-red-700"
          >
            <span className="flex min-w-0 items-center gap-2">
              <FiAlertTriangle className="h-4 w-4 shrink-0" />
              <span className="break-words">{flashError}</span>
            </span>
            <Button
              type="button"
              onClick={reloadFlash}
              disabled={flashLoading}
              className={buttonStyles.secondary}
              btnText="Retry"
            />
          </div>
        ) : null}

        <div className="mt-5 grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="min-w-0">
            <div className="overflow-hidden rounded-2xl bg-[#171512] p-5 text-white">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-white/20 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-white/75">
                  {flash.badge || "CAMPAIGN"}
                </span>
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    flash.enabled ? "bg-emerald-400" : "bg-white/30"
                  }`}
                />
              </div>
              <h3 className="mt-4 break-words text-2xl font-semibold leading-tight tracking-[-0.03em]">
                {flash.title || "Untitled banner"}
              </h3>
              <p className="mt-2 break-words text-sm leading-relaxed text-white/65">
                {flash.message || "Add a short message for the storefront banner."}
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 text-[10px] uppercase tracking-[0.18em] text-white/45">
                <span>{flash.enabled ? "Live on storefront" : "Hidden from storefront"}</span>
                <span>
                  {flash.endsAt ? `Ends ${formatDate(flash.endsAt)}` : "No end date"}
                </span>
              </div>
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-[#A29B91]">
              Preview reflects the banner copy. Click Save banner to publish changes to the
              storefront.
            </p>
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            <div className="min-w-0">
              <label htmlFor="flash-badge" className={labelClass}>
                Eyebrow badge
              </label>
              <input
                id="flash-badge"
                type="text"
                value={flash.badge || ""}
                onChange={(event) => updateFlash("badge", event.target.value)}
                placeholder="LIMITED RELEASE"
                className={inputClass}
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="flash-title" className={labelClass}>
                Banner title
              </label>
              <input
                id="flash-title"
                type="text"
                value={flash.title || ""}
                onChange={(event) => updateFlash("title", event.target.value)}
                placeholder="Atelier event title"
                className={inputClass}
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="flash-message" className={labelClass}>
                Banner message
              </label>
              <textarea
                id="flash-message"
                rows={3}
                value={flash.message || ""}
                onChange={(event) => updateFlash("message", event.target.value)}
                placeholder="Describe the offer..."
                className={textareaClass}
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="flash-ends-at" className={labelClass}>
                Ends at
              </label>
              <input
                id="flash-ends-at"
                type="datetime-local"
                value={toDateTimeLocal(flash.endsAt)}
                onChange={(event) =>
                  updateFlash(
                    "endsAt",
                    event.target.value ? new Date(event.target.value).toISOString() : "",
                  )
                }
                className={inputClass}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                onClick={saveFlash}
                disabled={savingFlash || flashLoading}
                className={buttonStyles.primary}
                btnText={savingFlash ? "Saving..." : "Save banner"}
              />
              <Button
                type="button"
                onClick={clearFlash}
                disabled={savingFlash || flashLoading}
                className={buttonStyles.secondary}
                btnText="Clear banner"
              />
            </div>
          </div>
        </div>
      </Card>

      <Card className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E1D8] p-4 sm:p-5">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#756F66]">
              Checkout incentives
            </p>
            <h2 className="mt-1.5 text-base font-semibold text-[#171512]">Promo codes</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              onClick={reloadCoupons}
              disabled={couponsLoading}
              className={buttonStyles.secondary}
              btnText={
                <>
                  <FiRefreshCw className={`h-4 w-4 ${couponsLoading ? "animate-spin" : ""}`} />
                  Refresh
                </>
              }
            />
            <Button
              type="button"
              onClick={openCreatePromo}
              className={buttonStyles.secondary}
              btnText={
                <>
                  <FiPlus className="h-4 w-4" />
                  Add promo
                </>
              }
            />
          </div>
        </div>

        {couponsError ? (
          <div
            role="alert"
            className="mx-4 mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-medium text-red-700 sm:mx-5"
          >
            <span className="flex min-w-0 items-center gap-2">
              <FiAlertTriangle className="h-4 w-4 shrink-0" />
              <span className="break-words">{couponsError}</span>
            </span>
            <Button
              type="button"
              onClick={reloadCoupons}
              className={buttonStyles.secondary}
              btnText="Retry"
            />
          </div>
        ) : null}

        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E6E1D8] bg-[#F7F5F2]/45 text-[9px] font-semibold uppercase tracking-[0.18em] text-[#A29B91]">
                <th className="py-3 pl-4 pr-4 font-semibold">Code</th>
                <th className="py-3 pr-4 font-semibold">Offer</th>
                <th className="py-3 pr-4 font-semibold">Minimum spend</th>
                <th className="py-3 pr-4 font-semibold">Expiry</th>
                <th className="py-3 pr-4 font-semibold">Redemptions</th>
                <th className="py-3 pr-4 font-semibold">Active</th>
                <th className="py-3 pr-4 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {couponsLoading && !promos.length ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-xs text-[#756F66]">
                    Loading promo codes...
                  </td>
                </tr>
              ) : promos.length ? (
                promos.map((promo) => {
                  const isExpired =
                    promo.expiry && new Date(`${promo.expiry}T23:59:59`).getTime() < Date.now();
                  const isPending = pendingPromoId === promo.id;
                  return (
                    <tr
                      key={promo.id}
                      className="border-b border-[#F0ECE5] text-xs transition-colors last:border-b-0 hover:bg-[#F7F5F2]/50"
                    >
                      <td className="whitespace-nowrap py-3 pl-4 pr-4">
                        <span className="inline-flex items-center rounded-lg border border-[#E6E1D8] bg-[#F7F5F2] px-2.5 py-1 text-[11px] font-semibold tracking-[0.08em] text-[#171512]">
                          {promo.code}
                        </span>
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 font-medium text-[#171512]">
                        {promo.couponType === "percent"
                          ? `${Number(promo.couponAmount)}% off`
                          : `${formatMoney(promo.couponAmount)} off`}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 text-[#756F66]">
                        {Number(promo.minimumAmount) > 0
                          ? formatMoney(promo.minimumAmount)
                          : "No minimum"}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4">
                        <span className="text-[#5F5A52]">
                          {promo.expiry ? formatDate(`${promo.expiry}T00:00:00`) : "No expiry"}
                        </span>
                        {isExpired ? (
                          <Badge tone="danger" className="ml-2">
                            Expired
                          </Badge>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 text-[#756F66]">
                        {Array.isArray(promo.redeemCustomers) ? promo.redeemCustomers.length : 0}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4">
                        <ToggleSwitch
                          checked={promo.status === "active"}
                          label={`Toggle ${promo.code}`}
                          onChange={() => {
                            if (!isPending) togglePromoActive(promo);
                          }}
                        />
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            aria-label={`Edit ${promo.code}`}
                            title="Edit promo"
                            onClick={() => openEditPromo(promo)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6E1D8] text-[#171512] transition-colors hover:border-[#171512] hover:bg-[#F7F5F2]"
                            btnText={<FiEdit2 className="h-3.5 w-3.5" />}
                          />
                          <Button
                            type="button"
                            aria-label={`Delete ${promo.code}`}
                            title="Delete promo"
                            onClick={() => setDeletePromo(promo)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6E1D8] text-[#756F66] transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                            btnText={<FiTrash2 className="h-3.5 w-3.5" />}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="px-4 py-8">
                    <EmptyState
                      icon={FiTag}
                      title="No promo codes yet"
                      description="Create your first incentive to welcome new clients or reward loyal ones."
                      action={
                        <Button
                          type="button"
                          onClick={openCreatePromo}
                          className={buttonStyles.primary}
                          btnText="Create promo"
                        />
                      }
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="min-w-0 p-4 sm:p-5">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#756F66]">
              Private list
            </p>
            <h2 className="mt-1.5 text-base font-semibold text-[#171512]">
              Newsletter subscribers
            </h2>
            <p className="mt-1 text-xs text-[#756F66]">
              {filteredSubscribers.length} of {subscriberList.length} subscribed emails
            </p>
          </div>
          <div className="relative w-full min-w-0 sm:max-w-xs">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[#8E877D]">
              <FiSearch className="h-4 w-4" />
            </span>
            <input
              type="text"
              value={subscriberSearch}
              autoComplete="off"
              aria-label="Search newsletter subscribers"
              placeholder="Search subscribers..."
              onChange={(event) => setSubscriberSearch(event.target.value)}
              className={`${inputClass} h-9 pl-9`}
            />
          </div>
        </div>

        {subscribersError ? (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-medium text-red-700"
          >
            <FiAlertTriangle className="h-4 w-4 shrink-0" />
            <span className="break-words">{subscribersError}</span>
          </div>
        ) : null}

        {filteredSubscribers.length ? (
          <div className="mt-4 grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {filteredSubscribers.map((subscriber) => (
              <div
                key={subscriber.key}
                className="flex min-w-0 items-center gap-3 rounded-xl border border-[#E6E1D8] bg-white p-3"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E6E1D8] bg-[#F7F5F2] text-[11px] font-semibold text-[#171512]">
                  {subscriber.email.slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-[#171512]">{subscriber.email}</p>
                  <p className="mt-0.5 text-[10px] text-[#756F66]">
                    {subscriber.joinedAt
                      ? `Joined ${relativeTime(subscriber.joinedAt)}`
                      : "Newsletter list"}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : subscribersError ? null : (
          <div className="mt-4">
            <EmptyState
              icon={FiUsers}
              title={subscriberList.length ? "No subscribers match" : "No subscribers yet"}
              description={
                subscriberList.length
                  ? "Try a different email search."
                  : "Signups from the storefront footer will appear here."
              }
              action={
                subscriberList.length ? (
                  <Button
                    type="button"
                    onClick={() => setSubscriberSearch("")}
                    className={buttonStyles.secondary}
                    btnText="Clear search"
                  />
                ) : null
              }
            />
          </div>
        )}
      </Card>

      <Drawer
        open={promoDrawerOpen}
        onClose={closePromoDrawer}
        title={editingPromo ? "Edit promo" : "New promo"}
        subtitle={
          editingPromo
            ? `Refining ${editingPromo.code}`
            : "Create a checkout incentive for the archive"
        }
        widthClass="sm:max-w-lg"
      >
        <form onSubmit={handlePromoSubmit} noValidate className="flex min-w-0 flex-col gap-4">
          {promoSubmitError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-700"
            >
              <FiAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="break-words">{promoSubmitError}</span>
            </div>
          ) : null}

          <div className="min-w-0">
            <label htmlFor="promo-code" className={labelClass}>
              Promo code
            </label>
            <input
              id="promo-code"
              type="text"
              value={promoForm.code}
              aria-invalid={Boolean(promoErrors.code)}
              onChange={(event) => updatePromoField("code", event.target.value.toUpperCase())}
              placeholder="e.g. PRIVATE15"
              className={`${inputClass} uppercase tracking-[0.08em]`}
            />
            {promoErrors.code ? (
              <p className="mt-1 text-[11px] text-[#C32929]">{promoErrors.code}</p>
            ) : null}
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <label htmlFor="promo-type" className={labelClass}>
                Reward type
              </label>
              <div className="relative min-w-0">
                <select
                  id="promo-type"
                  value={promoForm.type}
                  onChange={(event) => updatePromoField("type", event.target.value)}
                  className={selectClass}
                >
                  <option value="percent">Percentage off</option>
                  <option value="fixed">Fixed amount off</option>
                </select>
                <span className="pointer-events-none absolute right-0 top-0 flex h-10 w-9 items-center justify-center text-[#8E877D]">
                  <FiChevronDown className="h-3.5 w-3.5" />
                </span>
              </div>
            </div>

            <div className="min-w-0">
              <label htmlFor="promo-value" className={labelClass}>
                {promoForm.type === "percent" ? "Discount (%)" : "Discount (USD)"}
              </label>
              <input
                id="promo-value"
                type="number"
                min="0"
                step={promoForm.type === "percent" ? "1" : "0.01"}
                value={promoForm.value}
                aria-invalid={Boolean(promoErrors.value)}
                onChange={(event) => updatePromoField("value", event.target.value)}
                className={inputClass}
              />
              {promoErrors.value ? (
                <p className="mt-1 text-[11px] text-[#C32929]">{promoErrors.value}</p>
              ) : null}
            </div>

            <div className="min-w-0">
              <label htmlFor="promo-min-spend" className={labelClass}>
                Minimum spend (USD)
              </label>
              <input
                id="promo-min-spend"
                type="number"
                min="0"
                step="0.01"
                value={promoForm.minSpend}
                aria-invalid={Boolean(promoErrors.minSpend)}
                onChange={(event) => updatePromoField("minSpend", event.target.value)}
                className={inputClass}
              />
              {promoErrors.minSpend ? (
                <p className="mt-1 text-[11px] text-[#C32929]">{promoErrors.minSpend}</p>
              ) : null}
            </div>

            <div className="min-w-0">
              <label htmlFor="promo-expiry" className={labelClass}>
                Expiry date
              </label>
              <input
                id="promo-expiry"
                type="date"
                value={promoForm.expiry}
                aria-invalid={Boolean(promoErrors.expiry)}
                onChange={(event) => updatePromoField("expiry", event.target.value)}
                className={inputClass}
              />
              {promoErrors.expiry ? (
                <p className="mt-1 text-[11px] text-[#C32929]">{promoErrors.expiry}</p>
              ) : null}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E6E1D8] bg-[#F7F5F2]/60 px-3.5 py-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#171512]">Active at checkout</p>
              <p className="mt-0.5 text-[10px] text-[#756F66]">
                Pause anytime without deleting the code.
              </p>
            </div>
            <ToggleSwitch
              checked={Boolean(promoForm.active)}
              label="Toggle promo active"
              onChange={() => updatePromoField("active", !promoForm.active)}
            />
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-[#E6E1D8] pt-4 min-[420px]:flex-row min-[420px]:justify-end">
            <Button
              type="button"
              onClick={closePromoDrawer}
              disabled={submittingPromo}
              className={`${buttonStyles.secondary} w-full min-[420px]:w-auto`}
              btnText="Cancel"
            />
            <Button
              type="submit"
              disabled={submittingPromo}
              className={`${buttonStyles.primary} w-full min-[420px]:w-auto`}
              btnText={
                submittingPromo
                  ? "Saving..."
                  : editingPromo
                    ? "Save promo"
                    : "Create promo"
              }
            />
          </div>
        </form>
      </Drawer>

      <ConfirmDialog
        open={Boolean(deletePromo)}
        title="Delete promo code?"
        message={
          deletePromo
            ? `${deletePromo.code} will stop working at checkout and be removed from this campaign list.`
            : ""
        }
        confirmLabel={deletingPromo ? "Deleting..." : "Delete promo"}
        cancelLabel="Keep promo"
        onConfirm={confirmDeletePromo}
        onClose={() => {
          if (!deletingPromo) setDeletePromo(null);
        }}
      />
    </div>
  );
};

export default MarketingPromos;
