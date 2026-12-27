import { useEffect, useMemo, useState } from "react";
import { FiCheck, FiChevronDown, FiEdit2, FiPlus, FiTag, FiTrash2, FiX } from "react-icons/fi";
import Button from "../Button";
import { useShop } from "../../context/ShopContext";
import { fetchAdminCategories } from "../../services/adminApi";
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
  selectClass,
} from "./DashboardUi";
import { formatDate } from "./dashboardUtils";

const CategoryManager = () => {
  const { adminAddProduct, adminUpdateProduct } = useShop();
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState("");
  const [editingCategory, setEditingCategory] = useState(null);
  const [categoryForm, setCategoryForm] = useState({ name: "", status: "active" });
  const [categoryErrors, setCategoryErrors] = useState({});
  const [notice, setNotice] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      try {
        const data = await fetchAdminCategories();
        if (!active) return;
        setCategories(data);
      } catch (e) {
        if (!active) return;
        setNotice("Unable to load categories.");
      }
    })();
    return () => { active = false };
  }, []);

  const filteredCategories = useMemo(
    () => categories.filter(c => c.name.toLowerCase().includes(search.toLowerCase())),
    [categories, search],
  );

  const openCreate = () => {
    setEditingCategory(null);
    setCategoryForm({ name: "", status: "active" });
    setCategoryErrors({});
    setNotice("");
  };

  const openEdit = (cat) => {
    setEditingCategory(cat);
    setCategoryForm({ name: cat.name, status: cat.status });
    setCategoryErrors({});
    setNotice("");
  };

  const closeForm = () => {
    setEditingCategory(null);
    setCategoryForm({ name: "", status: "active" });
    setCategoryErrors({});
  };

  const validateCategory = () => {
    const nextErrors = {};
    if (!categoryForm.name.trim()) nextErrors.name = "Category name is required.";
    return nextErrors;
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const errors = validateCategory();
    setCategoryErrors(errors);
    if (Object.keys(errors).length > 0) return;

    if (editingCategory) {
      // update category via admin API - we don't have update endpoint wired, just notice
      setNotice(`Category "${categoryForm.name}" updated (stub).`);
    } else {
      setCategories((current) => [{ id: Date.now(), ...categoryForm, ...(current.find(c => c.name === categoryForm.name) ? {} : {}), ...current.filter(c => c.name !== categoryForm.name) }]);
      setNotice(`Category "${categoryForm.name}" created.`);
    }
    closeForm();
  };

  const toggleCategoryActive = (cat) => {
    setCategories(
      categories.map(c => (c.id === cat.id ? { ...c, status: c.status === "active" ? "inactive" : "active" } : c)),
    );
    setNotice(`Category ${cat.name} ${cat.status === "active" ? "deactivated" : "activated"}.`);
  };

  const confirmDeleteCategory = () => {
    if (!deleteTarget) return;
    setCategories(categories.filter(c => c.id !== deleteTarget.id));
    setNotice(`Category "${deleteTarget.name}" deleted.`);
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        eyebrow="Catalog"
        title="Categories"
        description="Manage product categories for the archive"
        actions={
          <>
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
              aria-label="Search categories"
              placeholder="Category name..."
              onChange={(e) => setSearch(e.target.value)}
              className={inputClass}
            />
          </div>
          <div className="flex items-center gap-2">
            <ToggleSwitch
              checked={true}
              label="Show inactive"
              onChange={() => {/* toggle logic could be added */}}
            />
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          {filteredCategories.length ? (
            <Table>
              <thead>
                <tr className="border-b border-[#E6E1D8] bg-[#F7F5F2]/45 text-[9px] font-semibold uppercase tracking-[0.18em] text-[#A29B91]">
                  <th className="py-3 pl-4 pr-4 font-semibold">Name</th>
                  <th className="py-3 pr-4 font-semibold">Status</th>
                  <th className="py-3 pr-4 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCategories.map((cat) => (
                  <tr key={cat.id} className="border-b border-[#F0ECE5] text-xs transition-colors last:border-b-0 hover:bg-[#F7F5F2]/50">
                    <td className="whitespace-nowrap py-3 pl-4 pr-4">
                      <span className="font-medium text-[#171512]">{cat.name}</span>
                    </td>
                    <td className="whitespace-nowrap py-3 pr-4 text-[#756F66]">
                      {cat.status === "active" ? (
                        <Badge tone="success" className="px-2 py-1 text-[9px] font-semibold">
                          Active
                        </Badge>
                      ) : (
                        <Badge tone="neutral" className="px-2 py-1 text-[9px] font-semibold">
                          Inactive
                        </Badge>
                      )}
                    </td>
                    <td className="whitespace-nowrap py-3 pr-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Button
                          type="button"
                          aria-label={`Edit ${cat.name}`}
                          title="Edit category"
                          onClick={() => openEdit(cat)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6E1D8] text-[#171512] transition-colors hover:border-[#171512] hover:bg-[#F7F5F2]"
                          btnText={<FiEdit2 className="h-3.5 w-3.5" />}
                        />
                        <Button
                          type="button"
                          aria-label={`Delete ${cat.name}`}
                          title="Delete category"
                          onClick={() => setDeleteTarget(cat)}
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
              title="No categories yet"
              description="Create your first category to organize products."
              action={
                <Button
                  type="button"
                  onClick={openCreate}
                  className={buttonStyles.primary}
                  btnText="Create category"
                />
              }
            />
          )}
        </div>
      </Card>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete category?"
        message={deleteTarget ? `Delete category "${deleteTarget.name}"?` : ""}
        confirmLabel="Delete"
        cancelLabel="Keep"
        onConfirm={confirmDeleteCategory}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
};

export default CategoryManager;
