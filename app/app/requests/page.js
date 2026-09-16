"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/client";
import StatusBadge from "@/components/StatusBadge";
import { RESULT_LABELS, ROLES, STATUSES, STATUS_LABELS } from "@/lib/constants";
import { CategoryBadges } from "@/components/CategoryBadges";
import { formatDateTime } from "@/lib/dates";
import Pagination from "@/components/Pagination";
import { usePagedList } from "@/lib/usePagedList";
import ExcelImport from "@/components/ExcelImport";
import { requestResultDest, requestResultTransferType } from "@/lib/requestDisplay";

export default function RequestsPage() {
  const { list, page, limit, total, pages, apply } = usePagedList();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [canExport, setCanExport] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  async function load(nextPage = page, nextLimit = limit) {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (status) sp.set("status", status);
    sp.set("page", String(nextPage));
    sp.set("limit", String(nextLimit));
    const d = await api(`/api/requests?${sp}`);
    if (!(d.list || []).length && (d.page || nextPage) > 1) {
      return load((d.page || nextPage) - 1, nextLimit);
    }
    apply(d, nextPage, nextLimit);
  }

  useEffect(() => {
    Promise.all([api("/api/auth/me"), api("/api/settings")])
      .then(([me, s]) => {
        const role = me.user?.activeRole;
        setCanExport(Boolean(s.settings?.allowRequestExcelExport?.[role]));
        setIsAdmin(role === ROLES.admin);
      })
      .catch(() => {});
    load(1).catch(() => {});
  }, []);

  const exportQuery = new URLSearchParams();
  if (q) exportQuery.set("q", q);
  if (status) exportQuery.set("status", status);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">لیست درخواست‌ها</h1>
      <div className="flex flex-wrap gap-2">
        <input className="input max-w-xs" placeholder="جستجو کد پیگیری / عنوان / پرسنلی / نام" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input max-w-xs" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">همه وضعیت‌ها</option>
          {Object.values(STATUSES).map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
          <option value="approved">{RESULT_LABELS.approved}</option>
          <option value="rejected">{RESULT_LABELS.rejected}</option>
        </select>
        <button className="btn-primary" onClick={() => load(1)}>
          جستجو
        </button>
        {canExport ? (
          <a className="btn-outline" href={`/api/requests/export?${exportQuery}`}>
            دریافت اکسل
          </a>
        ) : null}
      </div>
      {isAdmin ? (
        <div className="card p-4 space-y-3">
          <h2 className="font-bold">بارگذاری گروهی نتایج</h2>
          <p className="text-sm text-slate-600">
            قالب اکسل دو شیت دارد: شیت «نتایج» برای کد پرسنلی، وضعیت درخواست، توضیحات، مقصد نهایی منتقل‌شده و نوع انتقال (موقت / دائم، اختیاری)؛ شیت «وضعیت‌های مجاز» برای کپی دقیق وضعیت‌ها.
            برای هر کد پرسنلی فقط جدیدترین درخواست به‌روز می‌شود و درخواست‌های قبلی دست‌نخورده می‌مانند. اگر وضعیت «تایید درخواست» یا «رد درخواست» باشد، همان پیامک بررسی نهایی موردی برای پرسنل ارسال می‌شود. مقصد نهایی و نوع انتقال فقط برای تایید درخواست ذخیره و نمایش داده می‌شود.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <a className="btn-outline" href="/api/requests/results/template">
              دریافت قالب خام اکسل
            </a>
          </div>
          <ExcelImport url="/api/requests/results/import" onDone={() => load(1)} />
        </div>
      ) : null}
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>کد پیگیری</th>
              <th>عنوان درخواست</th>
              <th>کد پرسنلی</th>
              <th>نام</th>
              <th>نام خانوادگی</th>
              <th>دسته‌بندی</th>
              <th>منطقه</th>
              <th>وضعیت</th>
              <th>مقصد نهایی</th>
              <th>نوع انتقال</th>
              <th>به‌روزرسانی</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r._id}>
                <td>{r.trackingCode}</td>
                <td>{r.title || "—"}</td>
                <td>{r.personnelCode}</td>
                <td>{r.firstName || "—"}</td>
                <td>{r.lastName || "—"}</td>
                <td>
                  <CategoryBadges item={r} compact />
                </td>
                <td>{r.assignedRegionLabel || r.proposedRegionLabel || "—"}</td>
                <td>
                  <StatusBadge status={r.status} result={r.result} />
                </td>
                <td>{requestResultDest(r) || "—"}</td>
                <td>{requestResultTransferType(r) || "—"}</td>
                <td>{formatDateTime(r.updatedAt)}</td>
                <td>
                  <Link className="btn-outline" href={`/app/requests/${r._id}`}>
                    ورود / مشاهده
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination
        page={page}
        pages={pages}
        total={total}
        limit={limit}
        onPage={(p) => load(p, limit)}
        onLimit={(l) => load(1, l)}
      />
    </div>
  );
}
