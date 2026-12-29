import { useEffect, useMemo, useState } from "react";
import {
  FiAlertTriangle,
  FiCheck,
  FiRefreshCw,
  FiStar,
  FiTrash2,
} from "react-icons/fi";
import Button from "../Button";
import { deleteAdminReview, fetchAdminReviews } from "../../services/adminApi";
import { getErrorMessage } from "../../services/api";
import {
  Badge,
  Card,
  ConfirmDialog,
  EmptyState,
  PageHeader,
  Table,
  buttonStyles,
} from "./DashboardUi";
import { formatDate } from "./dashboardUtils";

const ReviewManager = () => {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadReviews = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const data = await fetchAdminReviews();
      setReviews(data.filter(Boolean));
    } catch (error) {
      setLoadError(getErrorMessage(error, "Unable to load reviews."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await fetchAdminReviews();
        if (!active) return;
        setReviews(data.filter(Boolean));
      } catch (error) {
        if (!active) return;
        setLoadError(getErrorMessage(error, "Unable to load reviews."));
      } finally {
        if (active) setLoading(false);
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

  const filteredReviews = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return reviews;
    return reviews.filter((review) =>
      [review.reviewerName, review.name, review.productId, review.productTitle, review.comment]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(needle)),
    );
  }, [reviews, search]);

  const confirmDeleteReview = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setActionError("");
    try {
      await deleteAdminReview(deleteTarget.id);
      setReviews((current) => current.filter((review) => review.id !== deleteTarget.id));
      setNotice(`Review from "${deleteTarget.reviewerName || "client"}" deleted.`);
      setDeleteTarget(null);
    } catch (error) {
      setActionError(
        getErrorMessage(
          error,
          `Unable to delete review from "${deleteTarget.reviewerName || "client"}".`,
        ),
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        eyebrow="Feedback"
        title="Reviews"
        description="Review customer feedback submitted from product pages. New reviews are created by verified customers from the storefront; admins can inspect or remove entries here."
        actions={
          <Button
            type="button"
            onClick={loadReviews}
            disabled={loading}
            className={buttonStyles.secondary}
            btnText={
              <>
                <FiRefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </>
            }
          />
        }
      />

      <div className="flex items-start gap-2 rounded-xl border border-[#E6E1D8] bg-white px-3.5 py-3 text-xs leading-relaxed text-[#756F66]">
        <FiAlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#A29B91]" />
        <span>
          Reviews are submitted by signed-in customers on product pages. Creating, editing or
          changing review status from the admin panel is not supported by the backend, so only
          listing and deletion are available here.
        </span>
      </div>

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

      <Card className="min-w-0 p-4 sm:p-5">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#756F66]">
            Search
          </p>
          <input
            type="text"
            value={search}
            autoComplete="off"
            aria-label="Search reviews"
            placeholder="Customer name, product ID or comment..."
            onChange={(event) => setSearch(event.target.value)}
            className="h-10 w-full min-w-0 rounded-xl border border-[#E6E1D8] bg-white px-3 text-sm text-[#171512] outline-none transition-colors placeholder:text-[#A29B91] focus:border-[#171512]"
          />
        </div>

        {loadError ? (
          <div
            role="alert"
            className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-medium text-red-700"
          >
            <span className="flex min-w-0 items-center gap-2">
              <FiAlertTriangle className="h-4 w-4 shrink-0" />
              <span className="break-words">{loadError}</span>
            </span>
            <Button
              type="button"
              onClick={loadReviews}
              className={buttonStyles.secondary}
              btnText="Retry"
            />
          </div>
        ) : null}

        <div className="mt-4 overflow-x-auto">
          {loading && !reviews.length ? (
            <p className="py-10 text-center text-xs text-[#756F66]">Loading reviews...</p>
          ) : filteredReviews.length ? (
            <Table>
              <thead>
                <tr className="border-b border-[#E6E1D8] bg-[#F7F5F2]/45 text-[9px] font-semibold uppercase tracking-[0.18em] text-[#A29B91]">
                  <th className="py-3 pl-4 pr-4 font-semibold">Customer</th>
                  <th className="py-3 pr-4 font-semibold">Product</th>
                  <th className="py-3 pr-4 font-semibold">Rating</th>
                  <th className="py-3 pr-4 font-semibold">Comment</th>
                  <th className="py-3 pr-4 font-semibold">Date</th>
                  <th className="py-3 pr-4 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredReviews.map((review) => (
                  <tr
                    key={review.id}
                    className="border-b border-[#F0ECE5] text-xs transition-colors last:border-b-0 hover:bg-[#F7F5F2]/50"
                  >
                    <td className="max-w-[180px] py-3 pl-4 pr-4">
                      <span className="block truncate font-medium text-[#171512]">
                        {review.reviewerName || "UOMO client"}
                      </span>
                    </td>
                    <td className="max-w-[170px] py-3 pr-4">
                      <span className="block truncate text-[11px] text-[#5F5A52]">
                        {review.productTitle || review.productId || "-"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap py-3 pr-4">
                      <Badge tone={review.rating >= 4 ? "success" : "neutral"}>
                        <FiStar className="h-3 w-3" />
                        {Number(review.rating) || 0}/5
                      </Badge>
                    </td>
                    <td className="max-w-[320px] py-3 pr-4">
                      <span className="block whitespace-normal break-words leading-relaxed text-[#5F5A52]">
                        {review.comment || "-"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap py-3 pr-4 text-[#756F66]">
                      {review.createdAt ? formatDate(review.createdAt) : "-"}
                    </td>
                    <td className="whitespace-nowrap py-3 pr-4 text-right">
                      <Button
                        type="button"
                        aria-label={`Delete review ${review.id}`}
                        title="Delete review"
                        onClick={() => setDeleteTarget(review)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6E1D8] text-[#756F66] transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                        btnText={<FiTrash2 className="h-3.5 w-3.5" />}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <EmptyState
              icon={FiStar}
              title={search ? "No reviews match" : "No reviews yet"}
              description={
                search
                  ? "Try a different search term."
                  : "Customer reviews submitted from product pages will appear here."
              }
              action={
                search ? (
                  <Button
                    type="button"
                    onClick={() => setSearch("")}
                    className={buttonStyles.secondary}
                    btnText="Clear search"
                  />
                ) : null
              }
            />
          )}
        </div>
      </Card>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete review?"
        message={
          deleteTarget
            ? `Delete the review from "${deleteTarget.reviewerName || "client"}"? This cannot be undone.`
            : ""
        }
        confirmLabel={deleting ? "Deleting..." : "Delete"}
        cancelLabel="Keep"
        onConfirm={confirmDeleteReview}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </div>
  );
};

export default ReviewManager;
