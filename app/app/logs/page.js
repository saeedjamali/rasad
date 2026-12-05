"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { formatDateTime, toFaDigits } from "@/lib/dates";
import { ACTION_LABELS, LOG_SECTIONS, ROLE_LABELS, SESSION_ACTIVE_MS } from "@/lib/constants";
import { formatLogDetails, logActionLabel } from "@/lib/logDisplay";
import Pagination from "@/components/Pagination";
import { PeriodBarChart, ReportSection } from "@/components/ReportVisuals";
import VisitStatsChips from "@/components/VisitStatsChips";
import ServerMonitor from "@/components/ServerMonitor";
import { usePagedList } from "@/lib/usePagedList";

function ActiveSessionCell({ session }) {
  if (!session?.lastSeenAt) return "—";
  const fresh = Date.now() - new Date(session.lastSeenAt).getTime() < SESSION_ACTIVE_MS;
  return (
    <div className="space-y-0.5 text-sm">
      <div className="flex flex-wrap items-center gap-1.5">
        {fresh ? (
          <span className="rounded-full bg-emerald-100 text-emerald-800 text-xs px-2 py-0.5">فعال</span>
        ) : null}
        <span>{formatDateTime(session.lastSeenAt)}</span>
      </div>
      {session.device ? <div className="text-xs text-slate-500">{session.device}</div> : null}
      {session.ip ? (
        <div className="text-xs text-slate-500" dir="ltr">
          {session.ip}
        </div>
      ) : null}
    </div>
  );
}

export default function LogsPage() {
  const [type, setType] = useState("audit");
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [action, setAction] = useState("");
  const [section, setSection] = useState("");
  const [stats, setStats] = useState(null);
  const { list, page, limit, total, pages, apply } = usePagedList();

  async function load(t = type, nextPage = page, nextLimit = limit, filters = {}) {
    const query = filters.q !== undefined ? filters.q : q;
    const roleFilter = filters.role !== undefined ? filters.role : role;
    const actionFilter = filters.action !== undefined ? filters.action : action;
    const sectionFilter = filters.section !== undefined ? filters.section : section;
    const sp = new URLSearchParams();
    sp.set("type", t);
    if (query) sp.set("q", query);
    if (roleFilter) sp.set("role", roleFilter);
    if (actionFilter) sp.set("action", actionFilter);
    if (sectionFilter && t !== "request") sp.set("section", sectionFilter);
    sp.set("page", String(nextPage));
    sp.set("limit", String(nextLimit));
    const d = await api(`/api/logs?${sp}`);
    if (!(d.list || []).length && (d.page || nextPage) > 1) {
      return load(t, (d.page || nextPage) - 1, nextLimit, { q: query, role: roleFilter, action: actionFilter, section: sectionFilter });
    }
    apply(d, nextPage, nextLimit);
    setStats(d.stats || null);
  }

  function filterByAction(nextAction) {
    setAction(nextAction);
    setQ("");
    load(type, 1, limit, { q: "", action: nextAction });
  }
  useEffect(() => {
    load("audit", 1);
  }, []);

  function switchType(next) {
    setType(next);
    load(next, 1);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">لاگ‌ها</h1>
          <p className="text-sm text-slate-500 mt-1">گزارش عملیات سیستم و درخواست‌ها</p>
        </div>
        {stats ? <VisitStatsChips activeUsers={stats.activeUsers} /> : null}
      </div>
      <ServerMonitor />
      <div className="flex gap-2">
        <button className={type === "audit" ? "btn-primary" : "btn-outline"} onClick={() => switchType("audit")}>
          لاگ سیستم
        </button>
        <button className={type === "request" ? "btn-primary" : "btn-outline"} onClick={() => switchType("request")}>
          لاگ درخواست‌ها
        </button>
      </div>
      <form
        className="flex flex-wrap gap-2 items-end"
        onSubmit={(e) => {
          e.preventDefault();
          load(type, 1);
        }}
      >
        <label className="text-sm">
          جستجو
          <input
            className="input mt-1 min-w-56 md:min-w-80"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={
              type === "request"
                ? "کد پرسنلی، نام، موبایل، عملیات، توضیح، کد پیگیری"
                : "کد پرسنلی، موبایل، نقش، عملیات، موجودیت، آی‌پی"
            }
          />
        </label>
        <label className="text-sm">
          نقش
          <select className="input mt-1 min-w-52" value={role} onChange={(e) => { setRole(e.target.value); load(type, 1, limit, { role: e.target.value }); }}>
            <option value="">همه نقش‌ها</option>
            {Object.entries(ROLE_LABELS).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          عملیات
          <select className="input mt-1 min-w-52" value={action} onChange={(e) => { setAction(e.target.value); load(type, 1, limit, { action: e.target.value }); }}>
            <option value="">همه عملیات</option>
            {Object.entries(ACTION_LABELS).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        </label>
        {type === "audit" ? (
          <label className="text-sm">
            منو
            <select className="input mt-1 min-w-52" value={section} onChange={(e) => { setSection(e.target.value); load(type, 1, limit, { section: e.target.value }); }}>
              <option value="">همه منوها</option>
              {LOG_SECTIONS.map((item) => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </select>
          </label>
        ) : null}
        <button className="btn-primary" type="submit">
          جستجو
        </button>
        {q || role || action || section ? (
          <button
            type="button"
            className="btn-outline"
            onClick={() => {
              setQ("");
              setRole("");
              setAction("");
              setSection("");
              load(type, 1, limit, { q: "", role: "", action: "", section: "" });
            }}
          >
            پاک کردن فیلتر
          </button>
        ) : null}
      </form>
      {stats ? (
        <div className="space-y-3">
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="card p-4">
              <div className="text-xs text-slate-500">کل عملیات</div>
              <div className="text-2xl font-bold mt-1">{toFaDigits(total)}</div>
            </div>
            <div className="card p-4">
              <div className="text-xs text-slate-500">عملیات امروز</div>
              <div className="text-2xl font-bold mt-1">{toFaDigits(stats.today)}</div>
            </div>
            <div className="card p-4">
              <div className="text-xs text-slate-500">کاربران یکتا</div>
              <div className="text-2xl font-bold mt-1">{toFaDigits(stats.users)}</div>
            </div>
          </div>
          <ReportSection
            title="گزارش عملیات"
            description="تعداد عملیات ثبت‌شده در ۳۰ روز اخیر و ۱۲ ماه شمسی"
            accent="border-s-[#0f3d5f]"
          >
            <PeriodBarChart
              daily={stats.timeSeries?.daily}
              monthly={stats.timeSeries?.monthly}
              series={[{ key: "count", label: "عملیات", color: "#0f3d5f" }]}
            />
          </ReportSection>
          <div className="card p-4">
            <h2 className="font-bold mb-3">آمار عملیات</h2>
            {stats.byAction?.length ? (
              <div className="space-y-3 max-h-80 overflow-auto">
                {stats.byAction.map((row) => {
                  const pct = total ? Math.round((row.count / total) * 100) : 0;
                  const label = logActionLabel(row.action);
                  return (
                    <button
                      key={row.action || "empty"}
                      type="button"
                      className="w-full text-start"
                      onClick={() => filterByAction(row.action)}
                    >
                      <div className="flex justify-between gap-3 text-sm mb-1">
                        <span>
                          {label}
                          {label !== row.action ? (
                            <span className="text-slate-400 text-xs ms-2" dir="ltr">
                              {row.action}
                            </span>
                          ) : null}
                        </span>
                        <span className="shrink-0 text-slate-600">
                          {toFaDigits(row.count)}
                          <span className="text-slate-400"> ({toFaDigits(pct)}٪)</span>
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100">
                        <div
                          className="h-2 rounded-full bg-[#0f3d5f]"
                          style={{ width: `${Math.max(pct, row.count ? 2 : 0)}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-slate-500">عملیاتی برای نمایش آمار نیست.</p>
            )}
            <p className="text-xs text-slate-400 mt-3">برای دیدن جزئیات هر عملیات، روی آن کلیک کنید.</p>
          </div>
        </div>
      ) : null}
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>زمان</th>
              <th>کاربر</th>
              <th>جلسه فعال</th>
              <th>شماره همراه</th>
              <th>نقش</th>
              <th>عملیات</th>
              <th>جزئیات</th>
            </tr>
          </thead>
          <tbody>
            {list.length ? (
              list.map((l) => {
                const actionFa = logActionLabel(l.action);
                return (
                <tr key={l._id}>
                  <td>{formatDateTime(l.createdAt)}</td>
                  <td>{l.actorPersonnelCode || l.actorName}</td>
                  <td>
                    <ActiveSessionCell session={l.activeSession} />
                  </td>
                  <td dir="ltr">{l.actorMobile || "—"}</td>
                  <td>{ROLE_LABELS[l.actorRole] || l.actorRole}</td>
                  <td>
                    <div>{actionFa}</div>
                    {actionFa !== l.action ? (
                      <div className="text-xs text-slate-400 mt-0.5" dir="ltr">
                        {l.action}
                      </div>
                    ) : null}
                  </td>
                  <td className="max-w-lg">
                    <div className="whitespace-pre-wrap leading-6">{formatLogDetails(l)}</div>
                  </td>
                </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={7} className="text-center text-slate-500 py-8">
                  موردی یافت نشد
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pagination
        page={page}
        pages={pages}
        total={total}
        limit={limit}
        onPage={(p) => load(type, p, limit)}
        onLimit={(l) => load(type, 1, l)}
      />
    </div>
  );
}
