import { useEffect, useMemo, useState } from "react";
import {
  FiAlertTriangle,
  FiCheck,
  FiEdit2,
  FiPlus,
  FiRefreshCw,
  FiTag,
  FiTrash2,
} from "react-icons/fi";
import Button from "../Button";
import {
  createAdminCategory,
  deleteAdminCategory,
  fetchAdminCategories,
  updateAdminCategory,
  updateAdminCategoryStatus,
} from "../../services/adminApi";
import { getErrorMessage } from "../../services/api";
import {
  Badge,
  Card,
  ConfirmDialog,
  Drawer,
  EmptyState,
  PageHeader,
  Table,
  buttonStyles,
  inputClass,
  labelClass,
  selectClass,
} from "./DashboardUi";

const STATUS_OPTIONS = ["active", "deactive"];

const CategoryManager = () => {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [categoryForm, setCategoryForm] = useState({ name: "", status: "active" });
  const [categoryErrors, setCategoryErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState("");
  const [pendingId, setPendingId] = useState("");
  const [notice, setNotice] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadCategories = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const data = await fetchAdminCategories();
      setCategories(data.filter(Boolean));
    } catch (error) {
      setLoadError(getErrorMessage(error, "Unable to load categories."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await fetchAdminCategories();
        if (!active) return;
        setCategories(data.filter(Boolean));
      } catch (error) {
        if (!active) return;
        setLoadError(getErrorMessage(error, "Unable to load categories."));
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

  const filteredCategories = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return categories;
    return categories.filter((category) =>
      String(category.name || "").toLowerCase().includes(needle),
    );
  }, [categories, search]);

  const openCreate = () => {
    setEditingCategory(null);
    setCategoryForm({ name: "", status: "active" });
    setCategoryErrors({});
    setActionError("");
    setDrawerOpen(true);
  };

  const openEdit = (category) => {
    setEditingCategory(category);
    setCategoryForm({
      name: category.name || "",
      status: STATUS_OPTIONS.includes(category.status) ? category.status : "active",
    });
    setCategoryErrors({});
    setActionError("");
    setDrawerOpen(true);
  };

  const closeForm = () => {
    if (submitting) return;
    setDrawerOpen(false);
    setEditingCategory(null);
    setCategoryForm({ name: "", status: "active" });
    setCategoryErrors({});
    setActionError("");
  };

  const validateCategory = () => {
    const nextErrors = {};
    if (!categoryForm.name.trim()) nextErrors.name = "Category name is required.";
    if (!STATUS_OPTIONS.includes(categoryForm.status)) {
      nextErrors.status = "Choose a valid status.";
    }
    return nextErrors;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const errors = validateCategory();
    setCategoryErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    setActionError("");
    const payload = {
      name: categoryForm.name.trim().toLowerCase(),
      status: categoryForm.status,
    };

    try {
      if (editingCategory) {
        const updated = await updateAdminCategory(editingCategory.id, payload);
        setCategories((current) =>
          current.map((category) =>
            category.id === editingCategory.id
              ? { ...category, ...updated, name: updated.name || payload.name }
              : category,
          ),
        );
        setNotice(`Category "${updated.name || payload.name}" updated.`);
      } else {
        const created = await createAdminCategory(payload);
        if (created?.id) {
          setCategories((current) => [created, ...current]);
        } else {
          await loadCategories();
        }
        setNotice(`Category "${created?.name || payload.name}" created.`);
      }
      setDrawerOpen(false);
      setEditingCategory(null);
      setCategoryForm({ name: "", status: "active" });
      setCategoryErrors({});
    } catch (error) {
      const message = getErrorMessage(error, "Unable to save category.");
      setActionError(message);
      if (message.toLowerCase().includes("already exist")) {
        setCategoryErrors({ name: "That category already exists." });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const toggleCategoryActive = async (category) => {
    const nextStatus = category.status === "active" ? "deactive" : "active";
    setPendingId(category.id);
    setActionError("");
    try {
      const updated = await updateAdminCategoryStatus(category.id, nextStatus);
      setCategories((current) =>
        current.map((entry) =>
          entry.id === category.id
            ? { ...entry, ...updated, status: updated.status || nextStatus }
            : entry,
        ),
      );
      setNotice(
        `Category "${category.name}" ${nextStatus === "active" ? "activated" : "deactivated"}.`,
      );
    } catch (error) {
      setActionError(
        getErrorMessage(error, `Unable to update category "${category.name}".`),
      );
    } finally {
      setPendingId("");
    }
  };

  const confirmDeleteCategory = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setActionError("");
    try {
      await deleteAdminCategory(deleteTarget.id);
      setCategories((current) => current.filter((category) => category.id !== deleteTarget.id));
      setNotice(`Category "${deleteTarget.name}" deleted.`);
      setDeleteTarget(null);
    } catch (error) {
      setActionError(
        getErrorMessage(error, `Unable to delete category "${deleteTarget.name}".`),
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        eyebrow="Catalog"
        title="Categories"
        description="Manage product categories for the archive."
        actions={
          <Button
            type="button"
            onClick={openCreate}
            className={buttonStyles.primary}
            btnText={
              <>
                <FiPlus className="h-4 w-4" />
                New category
              </>
            }
          />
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

      <Card className="min-w-0 p-4 sm:p-5">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#756F66]">
              Search
            </p>
            <input
              type="text"
              value={search}
              autoComplete="off"
              aria-label="Search categories"
              placeholder="Category name..."
              onChange={(event) => setSearch(event.target.value)}
              className={inputClass}
            />
          </div>
          <Button
            type="button"
            onClick={loadCategories}
            disabled={loading}
            className={buttonStyles.secondary}
            btnText={
              <>
                <FiRefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </>
            }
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
              onClick={loadCategories}
              className={buttonStyles.secondary}
              btnText="Retry"
            />
          </div>
        ) : null}

        <div className="mt-4 overflow-x-auto">
          {loading && !categories.length ? (
            <p className="py-10 text-center text-xs text-[#756F66]">Loading categories...</p>
          ) : filteredCategories.length ? (
            <Table>
              <thead>
                <tr className="border-b border-[#E6E1D8] bg-[#F7F5F2]/45 text-[9px] font-semibold uppercase tracking-[0.18em] text-[#A29B91]">
                  <th className="py-3 pl-4 pr-4 font-semibold">Name</th>
                  <th className="py-3 pr-4 font-semibold">Status</th>
                  <th className="py-3 pr-4 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCategories.map((category) => {
                  const isActive = category.status === "active";
                  const isPending = pendingId === category.id;
                  return (
                    <tr
                      key={category.id || category.name}
                      className="border-b border-[#F0ECE5] text-xs transition-colors last:border-b-0 hover:bg-[#F7F5F2]/50"
                    >
                      <td className="whitespace-nowrap py-3 pl-4 pr-4">
                        <span className="font-medium capitalize text-[#171512]">
                          {category.name || "-"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 text-[#756F66]">
                        <Badge
                          tone={isActive ? "success" : "neutral"}
                          className="px-2 py-1 text-[9px] font-semibold"
                        >
                          {isActive ? "Active" : "Deactive"}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            disabled={isPending}
                            onClick={() => toggleCategoryActive(category)}
                            className="inline-flex h-8 items-center justify-center rounded-lg border border-[#E6E1D8] bg-white px-2.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#171512] transition-colors hover:border-[#171512] hover:bg-[#F7F5F2] disabled:cursor-not-allowed disabled:opacity-50"
                            btnText={isActive ? "Deactivate" : "Activate"}
                          />
                          <Button
                            type="button"
                            aria-label={`Edit ${category.name}`}
                            title="Edit category"
                            onClick={() => openEdit(category)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6E1D8] text-[#171512] transition-colors hover:border-[#171512] hover:bg-[#F7F5F2]"
                            btnText={<FiEdit2 className="h-3.5 w-3.5" />}
                          />
                          <Button
                            type="button"
                            aria-label={`Delete ${category.name}`}
                            title="Delete category"
                            onClick={() => setDeleteTarget(category)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6E1D8] text-[#756F66] transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                            btnText={<FiTrash2 className="h-3.5 w-3.5" />}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          ) : (
            <EmptyState
              icon={FiTag}
              title={search ? "No categories match" : "No categories yet"}
              description={
                search
                  ? "Try a different search term."
                  : "Create your first category to organize products."
              }
              action={
                search ? (
                  <Button
                    type="button"
                    onClick={() => setSearch("")}
                    className={buttonStyles.secondary}
                    btnText="Clear search"
                  />
                ) : (
                  <Button
                    type="button"
                    onClick={openCreate}
                    className={buttonStyles.primary}
                    btnText="Create category"
                  />
                )
              }
            />
          )}
        </div>
      </Card>

      <Drawer
        open={drawerOpen}
        onClose={closeForm}
        title={editingCategory ? "Edit category" : "New category"}
        subtitle={
          editingCategory
            ? `Refining ${editingCategory.name || "category"}`
            : "Create a category for the archive"
        }
        widthClass="sm:max-w-md"
      >
        <form onSubmit={handleSubmit} noValidate className="flex min-w-0 flex-col gap-4">
          {actionError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-700"
            >
              <FiAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="break-words">{actionError}</span>
            </div>
          ) : null}

          <div className="min-w-0">
            <label htmlFor="category-name" className={labelClass}>
              Category name
            </label>
            <input
              id="category-name"
              type="text"
              value={categoryForm.name}
              autoComplete="off"
              aria-invalid={Boolean(categoryErrors.name)}
              onChange={(event) => {
                setCategoryForm((current) => ({ ...current, name: event.target.value }));
                if (categoryErrors.name) {
                  setCategoryErrors((current) => ({ ...current, name: undefined }));
                }
              }}
              placeholder="e.g. outerwear"
              className={inputClass}
            />
            {categoryErrors.name ? (
              <p className="mt-1 text-[11px] text-[#C32929]">{categoryErrors.name}</p>
            ) : null}
          </div>

          <div className="min-w-0">
            <label htmlFor="category-status" className={labelClass}>
              Status
            </label>
            <select
              id="category-status"
              value={categoryForm.status}
              onChange={(event) =>
                setCategoryForm((current) => ({ ...current, status: event.target.value }))
              }
              className={selectClass}
            >
              {STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {status === "active" ? "Active" : "Deactive"}
                </option>
              ))}
            </select>
            {categoryErrors.status ? (
              <p className="mt-1 text-[11px] text-[#C32929]">{categoryErrors.status}</p>
            ) : null}
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-[#E6E1D8] pt-4 min-[420px]:flex-row min-[420px]:justify-end">
            <Button
              type="button"
              onClick={closeForm}
              disabled={submitting}
              className={`${buttonStyles.secondary} w-full min-[420px]:w-auto`}
              btnText="Cancel"
            />
            <Button
              type="submit"
              disabled={submitting}
              className={`${buttonStyles.primary} w-full min-[420px]:w-auto`}
              btnText={
                submitting
                  ? "Saving..."
                  : editingCategory
                    ? "Save category"
                    : "Create category"
              }
            />
          </div>
        </form>
      </Drawer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete category?"
        message={
          deleteTarget
            ? `Delete category "${deleteTarget.name}"? This cannot be undone.`
            : ""
        }
        confirmLabel={deleting ? "Deleting..." : "Delete"}
        cancelLabel="Keep"
        onConfirm={confirmDeleteCategory}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </div>
  );
};

export default CategoryManager;
