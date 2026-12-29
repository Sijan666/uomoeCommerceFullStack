import { useEffect, useMemo, useRef, useState } from "react";
import {
  FiAlertTriangle,
  FiCheck,
  FiChevronDown,
  FiEdit2,
  FiPackage,
  FiPlus,
  FiSearch,
  FiTrash2,
} from "react-icons/fi";
import Button from "../Button";
import { useShop } from "../../context/ShopContext";
import {
  Badge,
  Card,
  ConfirmDialog,
  Drawer,
  EmptyState,
  PageHeader,
  ProductThumb,
  buttonStyles,
  inputClass,
  labelClass,
  selectClass,
  textareaClass,
} from "./DashboardUi";
import {
  appendActivity,
  formatMoney,
  getProductImage,
} from "./dashboardUtils";
import { fetchAdminCategories, fetchAdminSubCategories } from "../../services/adminApi";
import { getErrorMessage } from "../../services/api";

const STATUS_SELECT_OPTIONS = ["Active", "Draft", "Archived"];

const STATUS_TO_BACKEND = {
  Active: "approved",
  Approved: "approved",
  Draft: "pending",
  Pending: "pending",
  Archived: "rejected",
  Rejected: "rejected",
  approved: "approved",
  pending: "pending",
  rejected: "rejected",
};

const STATUS_TO_UI = {
  approved: "Active",
  pending: "Draft",
  rejected: "Archived",
};

const toUiStatus = (status) => STATUS_TO_UI[String(status || "").toLowerCase()] || "Draft";
const toBackendStatus = (status) =>
  STATUS_TO_BACKEND[status] || STATUS_TO_BACKEND[String(status || "").toLowerCase()] || "pending";

const EMPTY_FORM = {
  title: "",
  shortDescription: "",
  categoryId: "",
  subCategoryId: "",
  brand: "UOMO",
  price: "",
  discountPercentage: "0",
  stock: "0",
  status: "Active",
  thumbnail: "",
  sizes: "",
  description: "",
};

const statusTone = (status) => {
  if (status === "Active") return "success";
  if (status === "Draft") return "warning";
  return "neutral";
};

const ProductManager = ({ quickAddSignal = 0, onQuickAddHandled }) => {
  const {
    products,
    adminAddProduct,
    adminUpdateProduct,
    adminBulkUpdateProducts,
    adminDeleteProduct,
  } = useShop();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedIds, setSelectedIds] = useState([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [actionError, setActionError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [bulkUpdating, setBulkUpdating] = useState(false);
  const [notice, setNotice] = useState("");
  const [categories, setCategories] = useState([]);
  const [subCategories, setSubCategories] = useState([]);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState("");
  const handledSignalRef = useRef(0);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(""), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [categoryList, subCategoryList] = await Promise.all([
          fetchAdminCategories(),
          fetchAdminSubCategories(),
        ]);
        if (!active) return;
        setCategories(categoryList.filter(Boolean));
        setSubCategories(subCategoryList.filter(Boolean));
        setOptionsError("");
      } catch (error) {
        if (!active) return;
        setOptionsError(
          getErrorMessage(error, "Unable to load categories for the product form."),
        );
      } finally {
        if (active) setOptionsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const categoryOptions = useMemo(() => {
    const map = new Map();
    categories.forEach((category) => {
      if (category?.id) map.set(String(category.id), category.name || category.id);
    });
    products.forEach((product) => {
      if (product.categoryId && !map.has(String(product.categoryId))) {
        map.set(String(product.categoryId), product.category || product.categoryId);
      }
    });
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }, [categories, products]);

  const activeSubCategories = useMemo(
    () =>
      subCategories.filter(
        (subCategory) =>
          !form.categoryId || String(subCategory.categoryId) === String(form.categoryId),
      ),
    [form.categoryId, subCategories],
  );

  const filteredProducts = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return products.filter((product) => {
      const status = toUiStatus(product.status);
      const matchesSearch = needle
        ? [product.title, product.category, product.brand, product.slug]
            .filter(Boolean)
            .some((field) => String(field).toLowerCase().includes(needle))
        : true;
      const matchesCategory =
        categoryFilter === "all" ||
        product.category === categoryFilter ||
        String(product.categoryId) === String(categoryFilter);
      const matchesStatus = statusFilter === "all" || status === statusFilter;
      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [products, search, categoryFilter, statusFilter]);

  const openCreate = () => {
    setEditingProduct(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setActionError("");
    setFormOpen(true);
  };

  const openEdit = (product) => {
    setEditingProduct(product);
    setForm({
      title: product.title || "",
      shortDescription: product.shortDescription || "",
      categoryId: product.categoryId || "",
      subCategoryId: product.subCategoryId || "",
      brand: product.brand || "UOMO",
      price: product.price ?? "",
      discountPercentage: String(product.discountPercentage ?? 0),
      stock: String(product.stock ?? 0),
      status: toUiStatus(product.status),
      thumbnail: getProductImage(product),
      sizes: Array.isArray(product.sizes) ? product.sizes.join(", ") : "",
      description: product.description || "",
    });
    setErrors({});
    setActionError("");
    setFormOpen(true);
  };

  useEffect(() => {
    if (!quickAddSignal || quickAddSignal === handledSignalRef.current) return;
    handledSignalRef.current = quickAddSignal;
    openCreate();
    onQuickAddHandled?.();
  }, [quickAddSignal, onQuickAddHandled]);

  const closeForm = () => {
    if (submitting) return;
    setFormOpen(false);
    setEditingProduct(null);
    setErrors({});
    setActionError("");
  };

  const updateField = (field, value) => {
    setForm((current) => ({
      ...current,
      [field]: value,
      ...(field === "categoryId" ? { subCategoryId: "" } : {}),
    }));
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const validateForm = () => {
    const nextErrors = {};
    if (!form.title.trim()) nextErrors.title = "Product title is required.";
    if (!form.categoryId) nextErrors.categoryId = "Choose a category.";
    if (!form.subCategoryId) nextErrors.subCategoryId = "Choose a subcategory.";
    if (!form.shortDescription.trim()) nextErrors.shortDescription = "Short description is required.";
    if (!form.description.trim()) nextErrors.description = "Description is required.";
    const price = Number(form.price);
    if (form.price === "" || !Number.isFinite(price) || price <= 0) {
      nextErrors.price = "Enter a price greater than zero.";
    }
    const discount = Number(form.discountPercentage);
    if (!Number.isFinite(discount) || discount < 0 || discount >= 100) {
      nextErrors.discountPercentage = "Use a discount between 0 and 99.";
    } else if (price > 0 && ((price * (100 - discount)) / 100) >= price && discount > 0) {
      nextErrors.discountPercentage = "Discount must be lower than the price.";
    }
    const stock = Number(form.stock);
    if (!Number.isFinite(stock) || stock < 0) {
      nextErrors.stock = "Stock must be zero or more.";
    }
    return nextErrors;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = validateForm();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const discount = Number(form.discountPercentage) || 0;
    const values = {
      title: form.title.trim(),
      shortDescription: form.shortDescription.trim(),
      category: form.categoryId,
      subCategory: form.subCategoryId,
      brand: form.brand.trim() || "UOMO",
      price: Number(form.price),
      discountPrice: discount,
      discountType: "percent",
      stock: Math.floor(Number(form.stock) || 0),
      status: toBackendStatus(form.status),
      thumbnail: form.thumbnail.trim(),
      sizes: form.sizes,
      description: form.description.trim(),
    };

    setSubmitting(true);
    setActionError("");
    try {
      if (editingProduct) {
        await adminUpdateProduct(editingProduct.id, values);
        appendActivity("Product updated", `${values.title} was refined in the catalog`);
        setNotice(`${values.title} updated.`);
      } else {
        await adminAddProduct(values);
        appendActivity("Product added", `${values.title} joined the archive`);
        setNotice(`${values.title} added to the catalog.`);
      }
      setFormOpen(false);
      setEditingProduct(null);
      setErrors({});
    } catch (error) {
      setActionError(
        getErrorMessage(
          error,
          editingProduct ? "Unable to update product." : "Unable to create product.",
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const toggleSelect = (id) => {
    const key = String(id);
    setSelectedIds((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    );
  };

  const allFilteredSelected =
    filteredProducts.length > 0 &&
    filteredProducts.every((product) => selectedIds.includes(String(product.id)));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      const filteredIds = new Set(filteredProducts.map((product) => String(product.id)));
      setSelectedIds((current) => current.filter((id) => !filteredIds.has(id)));
    } else {
      setSelectedIds((current) =>
        Array.from(new Set([...current, ...filteredProducts.map((product) => String(product.id))])),
      );
    }
  };

  const applyBulkStatus = async (status) => {
    if (!selectedIds.length || bulkUpdating) return;
    const backendStatus = toBackendStatus(status);
    setBulkUpdating(true);
    setActionError("");
    try {
      await adminBulkUpdateProducts(selectedIds, { status: backendStatus });
      appendActivity("Catalog updated", `${selectedIds.length} pieces set to ${status}`);
      setNotice(
        `${selectedIds.length} product${selectedIds.length === 1 ? "" : "s"} set to ${status}.`,
      );
      setSelectedIds([]);
    } catch (error) {
      const failures = Array.isArray(error?.failures) ? error.failures : [];
      const failedDetail = failures.length
        ? ` Failed: ${failures
            .slice(0, 3)
            .map((failure) => `${failure.id} (${failure.message})`)
            .join("; ")}${failures.length > 3 ? ` and ${failures.length - 3} more` : ""}.`
        : "";
      setActionError(
        `${getErrorMessage(error, "Unable to update selected products.")}${failedDetail}`,
      );
    } finally {
      setBulkUpdating(false);
    }
  };

  const clearFilters = () => {
    setSearch("");
    setCategoryFilter("all");
    setStatusFilter("all");
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setActionError("");
    try {
      await adminDeleteProduct(deleteTarget.id);
      appendActivity("Product removed", `${deleteTarget.title} was removed from the archive`);
      setSelectedIds((current) => current.filter((id) => id !== String(deleteTarget.id)));
      setNotice(`${deleteTarget.title} removed from the catalog.`);
      setDeleteTarget(null);
    } catch (error) {
      setActionError(
        getErrorMessage(error, `Unable to delete "${deleteTarget.title}".`),
      );
    } finally {
      setDeleting(false);
    }
  };

  const hasFilters = Boolean(search.trim()) || categoryFilter !== "all" || statusFilter !== "all";
  const lowStockCount = products.filter((product) => Number(product.stock) <= 5).length;

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        eyebrow="Catalog"
        title="Products"
        description="Curate every piece in the archive — pricing, imagery, stock levels and publishing status."
        actions={
          <>
            <Badge tone="neutral" className="h-8 px-3">
              {products.length} pieces
            </Badge>
            {lowStockCount > 0 ? (
              <Badge tone="warning" className="h-8 px-3">
                <FiAlertTriangle className="h-3 w-3" />
                {lowStockCount} low stock
              </Badge>
            ) : null}
            <Button
              type="button"
              onClick={openCreate}
              className={buttonStyles.primary}
              btnText={
                <>
                  <FiPlus className="h-4 w-4" />
                  Add product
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

      {optionsError ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs font-medium text-amber-800"
        >
          <FiAlertTriangle className="h-4 w-4 shrink-0" />
          <span className="break-words">{optionsError}</span>
        </div>
      ) : null}

      <Card className="min-w-0">
        <div className="border-b border-[#E6E1D8] p-3.5 sm:p-4">
          <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_200px_165px]">
            <div className="relative min-w-0">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[#8E877D]">
                <FiSearch className="h-4 w-4" />
              </span>
              <input
                type="text"
                value={search}
                autoComplete="off"
                aria-label="Search products"
                placeholder="Search products, brands, categories..."
                onChange={(event) => setSearch(event.target.value)}
                className={`${inputClass} pl-9`}
              />
            </div>
            <div className="relative min-w-0">
              <select
                value={categoryFilter}
                aria-label="Filter by category"
                onChange={(event) => setCategoryFilter(event.target.value)}
                className={selectClass}
              >
                <option value="all">All categories</option>
                {categoryOptions.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
              <span className="pointer-events-none absolute right-0 top-0 flex h-10 w-9 items-center justify-center text-[#8E877D]">
                <FiChevronDown className="h-3.5 w-3.5" />
              </span>
            </div>
            <div className="relative min-w-0">
              <select
                value={statusFilter}
                aria-label="Filter by status"
                onChange={(event) => setStatusFilter(event.target.value)}
                className={selectClass}
              >
                <option value="all">All statuses</option>
                {STATUS_SELECT_OPTIONS.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
              <span className="pointer-events-none absolute right-0 top-0 flex h-10 w-9 items-center justify-center text-[#8E877D]">
                <FiChevronDown className="h-3.5 w-3.5" />
              </span>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-[#756F66]">
              Showing <span className="font-semibold text-[#171512]">{filteredProducts.length}</span>{" "}
              of {products.length} pieces
            </p>
            {hasFilters ? (
              <Button
                type="button"
                onClick={clearFilters}
                className={buttonStyles.ghost}
                btnText="Clear filters"
              />
            ) : null}
          </div>
        </div>

        {selectedIds.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 border-b border-[#E6E1D8] bg-[#F7F5F2]/70 px-3.5 py-3 sm:px-4">
            <span className="mr-1 text-[11px] font-medium text-[#756F66]">
              {selectedIds.length} selected
            </span>
            {STATUS_SELECT_OPTIONS.map((status) => (
              <Button
                key={status}
                type="button"
                disabled={bulkUpdating}
                onClick={() => applyBulkStatus(status)}
                className="inline-flex h-8 items-center justify-center rounded-lg border border-[#E6E1D8] bg-white px-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#171512] transition-colors hover:border-[#171512] disabled:cursor-not-allowed disabled:opacity-50"
                btnText={bulkUpdating ? "Updating..." : `Set ${status}`}
              />
            ))}
            <Button
              type="button"
              onClick={() => setSelectedIds([])}
              className={buttonStyles.ghost}
              btnText="Clear"
            />
          </div>
        ) : null}

        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E6E1D8] bg-[#F7F5F2]/45 text-[9px] font-semibold uppercase tracking-[0.18em] text-[#A29B91]">
                <th className="w-10 py-3 pl-4 pr-2 font-semibold">
                  <input
                    type="checkbox"
                    aria-label="Select all filtered products"
                    checked={allFilteredSelected}
                    onChange={toggleSelectAll}
                    className="h-4 w-4 cursor-pointer accent-[#171512]"
                  />
                </th>
                <th className="py-3 pr-4 font-semibold">Product</th>
                <th className="py-3 pr-4 font-semibold">Price</th>
                <th className="py-3 pr-4 font-semibold">Inventory</th>
                <th className="py-3 pr-4 font-semibold">Status</th>
                <th className="py-3 pr-4 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.length ? (
                filteredProducts.map((product) => {
                  const status = toUiStatus(product.status);
                  const stock = Number(product.stock) || 0;
                  const isSelected = selectedIds.includes(String(product.id));
                  return (
                    <tr
                      key={product.id}
                      className={`border-b border-[#F0ECE5] text-xs transition-colors last:border-b-0 ${
                        isSelected ? "bg-[#F7F5F2]/80" : "hover:bg-[#F7F5F2]/50"
                      }`}
                    >
                      <td className="py-3 pl-4 pr-2">
                        <input
                          type="checkbox"
                          aria-label={`Select ${product.title}`}
                          checked={isSelected}
                          onChange={() => toggleSelect(product.id)}
                          className="h-4 w-4 cursor-pointer accent-[#171512]"
                        />
                      </td>
                      <td className="max-w-[320px] py-3 pr-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <ProductThumb
                            src={getProductImage(product)}
                            fallbackSrc={product.images?.[1] || product.thumbnail}
                            alt={product.title}
                            className="h-12 w-12"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold text-[#171512]">
                              {product.title}
                            </p>
                            <p className="mt-0.5 truncate text-[11px] text-[#756F66]">
                              {product.category || "Archive"} · {product.brand || "UOMO"}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4">
                        <p className="font-semibold text-[#171512]">
                          {formatMoney(product.offerPrice ?? product.price)}
                        </p>
                        {Number(product.discountPercentage) > 0 ? (
                          <p className="mt-0.5 text-[10px] text-[#756F66]">
                            <span className="line-through">{formatMoney(product.price)}</span>{" "}
                            <span className="font-semibold text-[#C32929]">
                              -{Number(product.discountPercentage)}%
                            </span>
                          </p>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4">
                        {stock <= 0 ? (
                          <Badge tone="danger">Out of stock</Badge>
                        ) : stock <= 5 ? (
                          <Badge tone="warning">{stock} left</Badge>
                        ) : (
                          <span className="font-medium text-[#171512]">{stock} in stock</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4">
                        <Badge tone={statusTone(status)}>{status}</Badge>
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            aria-label={`Edit ${product.title}`}
                            title="Edit product"
                            onClick={() => openEdit(product)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6E1D8] text-[#171512] transition-colors hover:border-[#171512] hover:bg-[#F7F5F2]"
                            btnText={<FiEdit2 className="h-3.5 w-3.5" />}
                          />
                          <Button
                            type="button"
                            aria-label={`Delete ${product.title}`}
                            title="Delete product"
                            onClick={() => setDeleteTarget(product)}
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
                  <td colSpan={6} className="px-4 py-8">
                    <EmptyState
                      icon={FiPackage}
                      title={hasFilters ? "No products match" : "No products yet"}
                      description={
                        hasFilters
                          ? "Try a different search term or reset the catalog filters."
                          : "Add your first piece to begin curating the archive."
                      }
                      action={
                        hasFilters ? (
                          <Button
                            type="button"
                            onClick={clearFilters}
                            className={buttonStyles.secondary}
                            btnText="Clear filters"
                          />
                        ) : (
                          <Button
                            type="button"
                            onClick={openCreate}
                            className={buttonStyles.primary}
                            btnText="Add product"
                          />
                        )
                      }
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Drawer
        open={formOpen}
        onClose={closeForm}
        title={editingProduct ? "Edit product" : "Add product"}
        subtitle={
          editingProduct
            ? `Refining ${editingProduct.title}`
            : "Create a new piece for the UOMO archive"
        }
        widthClass="sm:max-w-xl"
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

          <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-[#E6E1D8] bg-[#F7F5F2]/60 p-3">
            <ProductThumb
              src={form.thumbnail}
              fallbackSrc={editingProduct?.images?.[1] || editingProduct?.thumbnail}
              alt={form.title || "Product preview"}
              className="h-16 w-16"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#171512]">
                {form.title.trim() || "Untitled piece"}
              </p>
              <p className="mt-0.5 text-[11px] text-[#756F66]">
                {categoryOptions.find((category) => category.id === form.categoryId)?.name ||
                  "Uncategorised"}{" "}
                ·{" "}
                {formatMoney(
                  Number(form.price) *
                    (1 - Math.min(95, Math.max(0, Number(form.discountPercentage) || 0)) / 100),
                )}
              </p>
              <p className="mt-1 text-[10px] leading-relaxed text-[#A29B91]">
                Imagery falls back gracefully if a URL is unavailable.
              </p>
            </div>
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="min-w-0 sm:col-span-2">
              <label htmlFor="product-title" className={labelClass}>
                Product title
              </label>
              <input
                id="product-title"
                type="text"
                value={form.title}
                aria-invalid={Boolean(errors.title)}
                onChange={(event) => updateField("title", event.target.value)}
                placeholder="e.g. Atelier Wool Overcoat"
                className={inputClass}
              />
              {errors.title ? (
                <p className="mt-1 text-[11px] text-[#C32929]">{errors.title}</p>
              ) : null}
            </div>

            <div className="min-w-0">
              <label htmlFor="product-category" className={labelClass}>
                Category
              </label>
              <div className="relative min-w-0">
                <select
                  id="product-category"
                  value={form.categoryId}
                  disabled={optionsLoading}
                  aria-invalid={Boolean(errors.categoryId)}
                  onChange={(event) => updateField("categoryId", event.target.value)}
                  className={selectClass}
                >
                  <option value="">Select category</option>
                  {categoryOptions.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
                <span className="pointer-events-none absolute right-0 top-0 flex h-10 w-9 items-center justify-center text-[#8E877D]">
                  <FiChevronDown className="h-3.5 w-3.5" />
                </span>
              </div>
              {errors.categoryId ? (
                <p className="mt-1 text-[11px] text-[#C32929]">{errors.categoryId}</p>
              ) : null}
            </div>

            <div className="min-w-0">
              <label htmlFor="product-subcategory" className={labelClass}>
                Subcategory
              </label>
              <div className="relative min-w-0">
                <select
                  id="product-subcategory"
                  value={form.subCategoryId}
                  disabled={optionsLoading || !form.categoryId}
                  aria-invalid={Boolean(errors.subCategoryId)}
                  onChange={(event) => updateField("subCategoryId", event.target.value)}
                  className={selectClass}
                >
                  <option value="">
                    {form.categoryId ? "Select subcategory" : "Choose a category first"}
                  </option>
                  {activeSubCategories.map((subCategory) => (
                    <option key={subCategory.id} value={subCategory.id}>
                      {subCategory.name}
                    </option>
                  ))}
                </select>
                <span className="pointer-events-none absolute right-0 top-0 flex h-10 w-9 items-center justify-center text-[#8E877D]">
                  <FiChevronDown className="h-3.5 w-3.5" />
                </span>
              </div>
              {errors.subCategoryId ? (
                <p className="mt-1 text-[11px] text-[#C32929]">{errors.subCategoryId}</p>
              ) : null}
            </div>

            <div className="min-w-0">
              <label htmlFor="product-brand" className={labelClass}>
                Brand
              </label>
              <input
                id="product-brand"
                type="text"
                value={form.brand}
                onChange={(event) => updateField("brand", event.target.value)}
                placeholder="UOMO"
                className={inputClass}
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="product-price" className={labelClass}>
                Price (USD)
              </label>
              <input
                id="product-price"
                type="number"
                min="0"
                step="0.01"
                value={form.price}
                aria-invalid={Boolean(errors.price)}
                onChange={(event) => updateField("price", event.target.value)}
                placeholder="0.00"
                className={inputClass}
              />
              {errors.price ? (
                <p className="mt-1 text-[11px] text-[#C32929]">{errors.price}</p>
              ) : null}
            </div>

            <div className="min-w-0">
              <label htmlFor="product-discount" className={labelClass}>
                Discount (%)
              </label>
              <input
                id="product-discount"
                type="number"
                min="0"
                max="95"
                step="1"
                value={form.discountPercentage}
                aria-invalid={Boolean(errors.discountPercentage)}
                onChange={(event) => updateField("discountPercentage", event.target.value)}
                placeholder="0"
                className={inputClass}
              />
              {errors.discountPercentage ? (
                <p className="mt-1 text-[11px] text-[#C32929]">{errors.discountPercentage}</p>
              ) : null}
            </div>

            <div className="min-w-0">
              <label htmlFor="product-stock" className={labelClass}>
                Stock
              </label>
              <input
                id="product-stock"
                type="number"
                min="0"
                step="1"
                value={form.stock}
                aria-invalid={Boolean(errors.stock)}
                onChange={(event) => updateField("stock", event.target.value)}
                placeholder="0"
                className={inputClass}
              />
              {errors.stock ? (
                <p className="mt-1 text-[11px] text-[#C32929]">{errors.stock}</p>
              ) : null}
            </div>

            <div className="min-w-0">
              <label htmlFor="product-status" className={labelClass}>
                Status
              </label>
              <div className="relative min-w-0">
                <select
                  id="product-status"
                  value={form.status}
                  onChange={(event) => updateField("status", event.target.value)}
                  className={selectClass}
                >
                  {STATUS_SELECT_OPTIONS.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
                <span className="pointer-events-none absolute right-0 top-0 flex h-10 w-9 items-center justify-center text-[#8E877D]">
                  <FiChevronDown className="h-3.5 w-3.5" />
                </span>
              </div>
            </div>

            <div className="min-w-0 sm:col-span-2">
              <label htmlFor="product-thumbnail" className={labelClass}>
                Thumbnail URL
              </label>
              <input
                id="product-thumbnail"
                type="url"
                value={form.thumbnail}
                onChange={(event) => updateField("thumbnail", event.target.value)}
                placeholder="https://..."
                className={inputClass}
              />
            </div>

            <div className="min-w-0 sm:col-span-2">
              <label htmlFor="product-sizes" className={labelClass}>
                Sizes
              </label>
              <input
                id="product-sizes"
                type="text"
                value={form.sizes}
                onChange={(event) => updateField("sizes", event.target.value)}
                placeholder="S, M, L, XL"
                className={inputClass}
              />
              <p className="mt-1 text-[10px] text-[#A29B91]">Separate sizes with commas.</p>
            </div>

            <div className="min-w-0 sm:col-span-2">
              <label htmlFor="product-description" className={labelClass}>
                Description
              </label>
              <textarea
                id="product-description"
                rows={4}
                value={form.description}
                aria-invalid={Boolean(errors.description)}
                onChange={(event) => updateField("description", event.target.value)}
                placeholder="Materials, fit and atelier notes..."
                className={textareaClass}
              />
              {errors.description ? (
                <p className="mt-1 text-[11px] text-[#C32929]">{errors.description}</p>
              ) : null}
            </div>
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
                  : editingProduct
                    ? "Save changes"
                    : "Add product"
              }
            />
          </div>
        </form>
      </Drawer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete product?"
        message={
          deleteTarget
            ? `${deleteTarget.title} will be removed from the catalog. This action cannot be undone.`
            : ""
        }
        confirmLabel={deleting ? "Deleting..." : "Delete"}
        cancelLabel="Keep product"
        onConfirm={confirmDelete}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </div>
  );
};

export default ProductManager;
