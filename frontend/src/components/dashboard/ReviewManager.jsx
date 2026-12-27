import { useEffect, useMemo, useState } from "react";
import { FiCheck, FiChevronDown, FiEdit2, FiPlus, FiTag, FiTrash2, FiX } from "react-icons/fi";
import Button from "../Button";
import { useShop } from "../../context/ShopContext";
import { fetchAdminReviews } from "../../services/adminApi";
import {
  Badge,
  Card,
  ConfirmDialog,
  Drawer,
  EmptyState,
  PageHeader,
  Table,
  ToggleSwitch,
  buttonStyles,
  inputClass,
  labelClass,
} from "./DashboardUi";
import { formatDate } from "./dashboardUtils";

const ReviewManager = () => {
  const [reviews, setReviews] = useState([]);
  const [search, setSearch] = useState("");
  const [editingReview, setEditingReview] = useState(null);
  const [reviewForm, setReviewForm] = useState({ productId: "", customerName: "", rating: 5, comment: "" });
  const [reviewErrors, setReviewErrors] = useState({});
  const [notice, setNotice] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      try {
        const data = await fetchAdminReviews();
        if (!active) return;
        setReviews(data);
      } catch (e) {
        if (!active) return;
        setNotice("Unable to load reviews.");
      }
    })();
    return () => { active = false };
  }, []);

  const filteredReviews = useMemo(
    () => reviews.filter(r => (r.customerName || "").toLowerCase().includes(search.toLowerCase())),
    [reviews, search],
  );

  const openCreate = () => {
    setEditingReview(null);
    setReviewForm({ productId: "", customerName: "", rating: 5, comment: "" });
    setReviewErrors({});
    setNotice("");
  };

  const openEdit = (rev) => {
    setEditingReview(rev);
    setReviewForm({
      productId: rev.productId || "",
      customerName: rev.customerName || "",
      rating: Number(rev.rating) || 5,
      comment: rev.comment || "",
    });
    setReviewErrors({});
    setNotice("");
  };

  const closeForm = () => {
    setEditingReview(null);
    setReviewForm({ productId: "", customerName: "", rating: 5, comment: "" });
    setReviewErrors({});
  };

  const validateReview = () => {
    const nextErrors = {};
    if (!reviewForm.comment.trim()) nextErrors.comment = "Comment is required.";
    if (reviewForm.rating <= 0 || reviewForm.rating > 5) nextErrors.rating = "Rating must be between 1 and 5.";
    return nextErrors;
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const errors = validateReview();
    setReviewErrors(errors);
    if (Object.keys(errors).length > 0) return;

    if (editingReview) {
      setNotice(`Review for product ${editingReview.productId} updated (stub).`);
    } else {
      setReviews((current) => [{ id: Date.now(), ...reviewForm, ...current }]);
      setNotice("Review added.");
    }
    closeForm();
  };

  const toggleReviewStatus = (rev) => {
    setReviews(
      reviews.map(r => (r.id === rev.id ? { ...r, status: r.status === "approved" ? "pending" : "approved" } : r)),
    );
    setNotice(`Review ${rev.status === "approved" ? "paused" : "activated"}.`);
  };

  const confirmDeleteReview = () => {
    if (!deleteTarget) return;
    setReviews(reviews.filter(r => r.id !== deleteTarget.id));
    setNotice(`Review "${deleteTarget.customerName}" deleted.`);
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        eyebrow="Feedback"
        title="Reviews"
        description="Manage customer reviews for the archive"
        actions={
          <>
            <Button
              type="button"
              onClick={openCreate}
              className={buttonStyles.primary}
              btnText={
                <>
                  <FiPlus className="h-4 w-4" />
                  New review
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

      <Card className="min-w-0 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#756F66]">
              Search
            </p>
            <input
              type="text"
              value={search}
              autoComplete="off"
              aria-label="Search reviews"
              placeholder="Customer name or product ID..."
              onChange={(e) => setSearch(e.target.value)}
              className={inputClass}
            />
          </div>
          <div className="flex items-center gap-2">
            <ToggleSwitch
              checked={true}
              label="Show pending"
              onChange={() => {/* toggle logic */}}
            />
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          {filteredReviews.length ? (
            <Table>
              <thead>
                <tr className="border-b border-[#E6E1D8] bg-[#F7F5F2]/45 text-[9px] font-semibold uppercase tracking-[0.18em] text-[#A29B91]">
                  <th className="py-3 pl-4 pr-4 font-semibold">Customer</th>
                  <th className="py-3 pr-4 font-semibold">Product ID</th>
                  <th className="py-3 pr-4 font-semibold">Rating</th>
                  <th className="py-3 pr-4 font-semibold">Comment</th>
                  <th className="py-3 pr-4 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredReviews.map((rev) => (
                  <tr key={rev.id} className="border-b border-[#F0ECE5] text-xs transition-colors last:border-b-0 hover:bg-[#F7F5F2]/50">
                    <td className="whitespace-nowrap py-3 pl-4 pr-4">
                      <span className="font-medium text-[#171512]">{rev.customerName || "Anonymous"}</span>
                    </td>
                    <td className="whitespace-nowrap py-3 pr-4">
                      <span className="font-medium text-[#171512]">{rev.productId || "-"}</span>
                    </td>
                    <td className="whitespace-nowrap py-3 pr-4">
                      {Number(rev.rating) || "-"}
                    </td>
                    <td className="whitespace-nowrap py-3 pr-4">
                      <span className="truncate text-[10px] text-[#171512]">{rev.comment || "-"}</span>
                    </td>
                    <td className="whitespace-nowrap py-3 pr-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Button
                          type="button"
                          aria-label={`Edit review ${rev.id}`}
                          title="Edit review"
                          onClick={() => openEdit(rev)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6E1D8] text-[#171512] transition-colors hover:border-[#171512] hover:bg-[#F7F5F2]"
                          btnText={<FiEdit2 className="h-3.5 w-3.5" />}
                        />
                        <Button
                          type="button"
                          aria-label={`Delete review ${rev.id}`}
                          title="Delete review"
                          onClick={() => setDeleteTarget(rev)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6E1D8] text-[#756F66] transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                          btnText={<FiTrash2 className="h-3.5 w-3.5" />}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <EmptyState
              icon={FiTag}
              title="No reviews yet"
              description="Customer reviews will appear here."
              action={
                <Button
                  type="button"
                  onClick={openCreate}
                  className={buttonStyles.primary}
                  btnText="Add review"
                />
              }
            />
          )}
        </div>
      </Card>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete review?"
        message={deleteTarget ? `Delete review "${deleteTarget.customerName}"?` : ""}
        confirmLabel="Delete"
        cancelLabel="Keep"
        onConfirm={confirmDeleteReview}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
};

export default ReviewManager;
