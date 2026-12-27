import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FiCheckCircle,
  FiClock,
  FiGlobe,
  FiMail,
  FiRefreshCw,
  FiSearch,
  FiUsers as FiUsersIcon,
} from "react-icons/fi";
import Button from "../Button";
import { getErrorMessage } from "../../services/api";
import {
  Badge,
  Card,
  EmptyState,
  PageHeader,
  buttonStyles,
  inputClass,
} from "./DashboardUi";
import { fetchUsers, formatDate } from "./dashboardUtils";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "verified", label: "Verified" },
  { id: "pending", label: "Pending" },
  { id: "google", label: "Google" },
  { id: "email", label: "Email" },
];

const initialsFor = (name, email) => {
  const source = String(name || email || "User").trim();
  const parts = source.split(/\s+/).filter(Boolean).slice(0, 2);
  const initials = parts.map((part) => part[0]?.toUpperCase()).join("");
  return initials || "U";
};

const formatRole = (role) => {
  const value = String(role || "user").trim().toLowerCase();
  if (!value) return "User";
  return value.charAt(0).toUpperCase() + value.slice(1);
};

const Users = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  const loadUsers = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError("");

    try {
      const data = await fetchUsers();
      setUsers(Array.isArray(data) ? data : []);
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Unable to load registered users."));
      setUsers([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const safeUsers = useMemo(
    () => (Array.isArray(users) ? users.filter(Boolean) : []),
    [users],
  );

  const stats = useMemo(() => {
    const verified = safeUsers.filter((account) => account.isVerified).length;
    const google = safeUsers.filter((account) => account.authProvider === "google").length;
    return {
      total: safeUsers.length,
      verified,
      unverified: safeUsers.length - verified,
      google,
      email: safeUsers.length - google,
    };
  }, [safeUsers]);

  const filterCounts = useMemo(
    () => ({
      all: stats.total,
      verified: stats.verified,
      pending: stats.unverified,
      google: stats.google,
      email: stats.email,
    }),
    [stats],
  );

  const filteredUsers = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return safeUsers.filter((account) => {
      const matchesFilter =
        filter === "all" ||
        (filter === "verified" && account.isVerified) ||
        (filter === "pending" && !account.isVerified) ||
        (filter === "google" && account.authProvider === "google") ||
        (filter === "email" && account.authProvider !== "google");
      const matchesSearch = needle
        ? [account.fullName, account.email]
            .filter(Boolean)
            .some((field) => String(field).toLowerCase().includes(needle))
        : true;
      return matchesFilter && matchesSearch;
    });
  }, [safeUsers, search, filter]);

  const summaryCards = [
    {
      label: "Total Users",
      value: stats.total,
      hint: "registered accounts",
      icon: FiUsersIcon,
      tone: "bg-[#F7F5F2] text-[#171512]",
    },
    {
      label: "Verified",
      value: stats.verified,
      hint: "confirmed emails",
      icon: FiCheckCircle,
      tone: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Unverified",
      value: stats.unverified,
      hint: "pending verification",
      icon: FiClock,
      tone: "bg-amber-50 text-amber-700",
    },
    {
      label: "Google Sign-ups",
      value: stats.google,
      hint: "via Google OAuth",
      icon: FiGlobe,
      tone: "bg-red-50 text-[#C32929]",
    },
    {
      label: "Email Sign-ups",
      value: stats.email,
      hint: "via email & password",
      icon: FiMail,
      tone: "bg-sky-50 text-sky-700",
    },
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        eyebrow="Accounts"
        title="Users"
        description="Every account created on the storefront, whether by email or Google, including clients who have not placed an order yet."
        actions={
          <Button
            type="button"
            onClick={() => loadUsers(true)}
            disabled={loading || refreshing}
            className={buttonStyles.secondary}
            btnText={
              <>
                <FiRefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
                {refreshing ? "Refreshing..." : "Refresh"}
              </>
            }
          />
        }
      />

      {error ? (
        <div
          role="alert"
          className="flex min-w-0 items-center gap-2 rounded-xl border border-[#E8C9C9] bg-[#FFF8F7] px-3.5 py-3 text-xs leading-relaxed text-[#9F1D2B]"
        >
          <span className="break-words">{error}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:gap-4 xl:grid-cols-5">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label} className="min-w-0 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#756F66]">
                    {card.label}
                  </p>
                  <p className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-[#171512]">
                    {Number(card.value || 0).toLocaleString("en-US")}
                  </p>
                  <p className="mt-1 truncate text-[11px] text-[#756F66]">{card.hint}</p>
                </div>
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${card.tone}`}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>
              </div>
            </Card>
          );
        })}
      </div>

      <Card className="min-w-0">
        <div className="border-b border-[#E6E1D8] p-3.5 sm:p-4">
          <div className="relative min-w-0">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[#8E877D]">
              <FiSearch className="h-4 w-4" />
            </span>
            <input
              type="text"
              value={search}
              autoComplete="off"
              aria-label="Search users by name or email"
              placeholder="Search by name or email..."
              onChange={(event) => setSearch(event.target.value)}
              className={`${inputClass} pl-9`}
            />
          </div>

          <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1">
            {FILTERS.map((option) => {
              const isActive = filter === option.id;
              return (
                <Button
                  key={option.id}
                  type="button"
                  onClick={() => setFilter(option.id)}
                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[10px] font-semibold uppercase tracking-[0.12em] transition-colors ${
                    isActive
                      ? "border-[#171512] bg-[#171512] text-white"
                      : "border-[#E6E1D8] bg-white text-[#756F66] hover:border-[#171512] hover:text-[#171512]"
                  }`}
                  btnText={
                    <>
                      {option.label}
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[9px] leading-none ${
                          isActive ? "bg-white/15 text-white" : "bg-[#F7F5F2] text-[#756F66]"
                        }`}
                      >
                        {filterCounts[option.id] ?? 0}
                      </span>
                    </>
                  }
                />
              );
            })}
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 px-4 py-12 text-center">
            <span className="h-8 w-8 animate-spin rounded-full border-2 border-[#E6E1D8] border-t-[#171512]" />
            <p className="text-xs text-[#756F66]">Loading registered users...</p>
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E6E1D8] bg-[#F7F5F2]/45 text-[9px] font-semibold uppercase tracking-[0.18em] text-[#A29B91]">
                  <th className="py-3 pl-4 pr-4 font-semibold">Full name</th>
                  <th className="py-3 pr-4 font-semibold">Email</th>
                  <th className="py-3 pr-4 font-semibold">Signup method</th>
                  <th className="py-3 pr-4 font-semibold">Verification</th>
                  <th className="py-3 pr-4 font-semibold">Role</th>
                  <th className="py-3 pr-4 font-semibold">Joined</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.length ? (
                  filteredUsers.map((account) => (
                    <tr
                      key={account.id || account.email}
                      className="border-b border-[#F0ECE5] text-xs transition-colors last:border-b-0 hover:bg-[#F7F5F2]/50"
                    >
                      <td className="max-w-[230px] py-3 pl-4 pr-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E6E1D8] bg-[#F7F5F2] text-[11px] font-semibold text-[#171512]">
                            {initialsFor(account.fullName, account.email)}
                          </span>
                          <p className="truncate text-[13px] font-semibold text-[#171512]">
                            {account.fullName || "Unnamed account"}
                          </p>
                        </div>
                      </td>
                      <td className="max-w-[220px] py-3 pr-4">
                        <p className="truncate text-[#171512]">
                          {account.email || "No email on file"}
                        </p>
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4">
                        {account.authProvider === "google" ? (
                          <Badge tone="brand">Google</Badge>
                        ) : (
                          <Badge tone="neutral">Email</Badge>
                        )}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4">
                        {account.isVerified ? (
                          <Badge tone="success">Verified</Badge>
                        ) : (
                          <Badge tone="warning">Pending</Badge>
                        )}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4">
                        <Badge
                          tone={account.role === "admin" ? "dark" : "neutral"}
                          className="capitalize"
                        >
                          {formatRole(account.role)}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 text-[#756F66]">
                        {account.createdAt ? formatDate(account.createdAt) : "—"}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="px-4 py-8">
                      <EmptyState
                        icon={FiUsersIcon}
                        title={
                          safeUsers.length ? "No users match" : "No registered users yet"
                        }
                        description={
                          safeUsers.length
                            ? "Try a different search term or filter to find an account."
                            : "New email and Google accounts will appear here as soon as they sign up."
                        }
                        action={
                          safeUsers.length ? (
                            <Button
                              type="button"
                              onClick={() => {
                                setSearch("");
                                setFilter("all");
                              }}
                              className={buttonStyles.secondary}
                              btnText="Reset filters"
                            />
                          ) : (
                            <Button
                              type="button"
                              onClick={() => loadUsers(true)}
                              disabled={refreshing}
                              className={buttonStyles.secondary}
                              btnText="Refresh users"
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
        )}
      </Card>
    </div>
  );
};

export default Users;
