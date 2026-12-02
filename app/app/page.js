"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/client";
import {
  APPLICANT_EXTRA_GROUPS,
  APPLICANT_FIELDS,
  PERSONNEL_MAIN_FIELDS,
  PERSONNEL_VISIBLE_FIELDS,
  ROLE_LABELS,
  STATUSES,
} from "@/lib/constants";
import AnnouncementDates from "@/components/AnnouncementDates";
import AnnouncementMedia from "@/components/AnnouncementMedia";
import HomeReports from "@/components/HomeReports";
import VisitStatsChips from "@/components/VisitStatsChips";
import StatusBadge from "@/components/StatusBadge";
import { CategoryBadges } from "@/components/CategoryBadges";
import FinalResultNote from "@/components/FinalResultNote";
import { toFaDigits } from "@/lib/dates";
import { CareGuide, CareWeekReport } from "@/components/CareManagerHelp";
import { applicantRegionValue } from "@/components/RegionSelect";

const fieldLabel = Object.fromEntries(APPLICANT_FIELDS);
const mainFieldSet = new Set(PERSONNEL_MAIN_FIELDS);
const detailGroups = APPLICANT_EXTRA_GROUPS.map((group) => ({
  ...group,
  keys: group.keys.filter((k) => PERSONNEL_VISIBLE_FIELDS.includes(k) && !mainFieldSet.has(k)),
})).filter((group) => group.keys.length);

function FieldCard({ fieldKey, applicant }) {
  return (
    <div className="card p-3">
      <div className="text-xs text-slate-500">{fieldLabel[fieldKey]}</div>
      <div className="mt-1">{applicantRegionValue(applicant, fieldKey) || "—"}</div>
    </div>
  );
}

export default function AppHome() {
  const [me, setMe] = useState(null);
  const [applicant, setApplicant] = useState(null);
  const [news, setNews] = useState([]);
  const [request, setRequest] = useState(null);
  const [allowNewRequestAfterFinal, setAllowNewRequestAfterFinal] = useState(false);
  const [allowRequestSubmit, setAllowRequestSubmit] = useState(true);
  const [reports, setReports] = useState(null);
  const [visits, setVisits] = useState(null);
  const [showDetails, setShowDetails] = useState(false);
  const [careSummary, setCareSummary] = useState(null);

  useEffect(() => {
    api("/api/auth/me").then((d) => {
      setMe(d.user);
      if (d.user?.roles?.includes("personnel") || d.user?.activeRole === "personnel") {
        api("/api/applicants/me").then((a) => setApplicant(a.item));
        api("/api/requests").then((r) => {
          const items = r.list || [];
          setRequest(items.find((x) => x.status !== STATUSES.REVIEW_RESULT) || items[0] || null);
          setAllowNewRequestAfterFinal(Boolean(r.allowNewRequestAfterFinal));
          setAllowRequestSubmit(r.allowRequestSubmit !== false);
        });
      }
      if (["hr_manager", "director_general", "admin", "province_transfer"].includes(d.user?.activeRole)) {
        api("/api/reports").then(setReports).catch(() => {});
      }
      if (["org_unit_manager", "district_head", "director_general", "admin"].includes(d.user?.activeRole)) {
        api("/api/care-forms?scope=home").then(setCareSummary).catch(() => {});
      }
    });
    api("/api/announcements").then((d) => setNews(d.list || []));
    api("/api/visits").then(setVisits).catch(() => {});
  }, []);

  const role = me?.activeRole;
  const isPersonnel = role === "personnel";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">صفحه اصلی</h1>
          <p className="text-slate-500 text-sm">سامانه رصد و پایش درخواست‌های انتقال</p>
        </div>
        {visits ? (
          <VisitStatsChips
            opsToday={visits.opsToday}
            opsTotal={visits.opsTotal}
            activeUsers={visits.activeUsers}
          />
        ) : null}
      </div>

      {reports ? <HomeReports reports={reports} /> : null}

      {careSummary?.cards?.length ? (
        <section className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold">فرم آماری دستورالعمل موقت کنترل، پیشگیری و مراقبت</h2>
            <Link href="/app/care-forms" className="text-sm text-teal-700">مشاهده جزئیات</Link>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
            {careSummary.cards.map((card) => (
              <div key={card.label} className="card p-3">
                <div className="text-xs text-slate-500">{card.label}</div>
                <div className="mt-1 text-xl font-bold">{toFaDigits(card.value)}</div>
              </div>
            ))}
          </div>
          {role === "org_unit_manager" ? (
            <div className="space-y-3">
              <CareGuide title="راهنمای ثبت فرم آماری دستورالعمل موقت کنترل، پیشگیری و مراقبت" morningDeadline={careSummary.rules?.morningDeadline} afternoonDeadline={careSummary.rules?.afternoonDeadline} />
              <div className="card p-3">
                <CareWeekReport week={careSummary.week || []} />
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {news.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-bold">اطلاعیه‌ها</h2>
          {news.map((n) => (
            <div key={n._id} className="card p-4 border-r-4 border-r-[#c9a227]">
              <div className="font-medium">{n.title}</div>
              <AnnouncementDates item={n} />
              <p className="text-xs text-slate-500 mt-0.5">
                مخاطب: {!n.roles?.length ? "همه نقش‌ها" : n.roles.map((r) => ROLE_LABELS[r] || r).join("، ")}
              </p>
              <p className="text-sm text-slate-600 mt-1 whitespace-pre-wrap">{n.body}</p>
              {n.imageUrl ? (
                <AnnouncementMedia
                  url={n.imageUrl}
                  name={n.imageName}
                  title={n.title}
                  className="max-h-56 w-full rounded-lg object-contain bg-slate-50"
                />
              ) : null}
            </div>
          ))}
        </section>
      )}

      {isPersonnel && (
        <section className="space-y-4">
          <h2 className="font-bold">اطلاعات متقاضی</h2>
          {!applicant ? (
            <div className="card p-4 text-sm">رکورد متقاضی برای این کد پرسنلی یافت نشد.</div>
          ) : (
            <div className="space-y-4">
              <div className="grid md:grid-cols-3 gap-3">
                {PERSONNEL_MAIN_FIELDS.map((k) => (
                  <FieldCard key={k} fieldKey={k} applicant={applicant} />
                ))}
              </div>
              <div>
                <button type="button" className="btn-outline" onClick={() => setShowDetails((v) => !v)}>
                  {showDetails ? "بستن جزئیات" : "مشاهده جزئیات"}
                </button>
                {showDetails ? (
                  <div className="mt-4 space-y-5">
                    {detailGroups.map((group) => (
                      <div key={group.title}>
                        <h3 className="text-sm font-medium text-slate-600 mb-2">{group.title}</h3>
                        <div className="grid md:grid-cols-3 gap-3">
                          {group.keys.map((k) => (
                            <FieldCard key={k} fieldKey={k} applicant={applicant} />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 mt-2">
                    جنسیت، وضعیت تاهل، نوع استخدام و بقیه فیلدها در جزئیات هستند.
                  </p>
                )}
              </div>
            </div>
          )}

          {request ? (
            <div className="card p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium">{request.title || `گردش کار درخواست ${request.trackingCode}`}</div>
                  {request.title ? (
                    <div className="text-xs text-slate-500">کد پیگیری: {request.trackingCode}</div>
                  ) : null}
                  <StatusBadge status={request.status} result={request.result} forUser />
                  <div className="mt-2">
                    <CategoryBadges item={request} compact />
                  </div>
                </div>
                <Link href={`/app/request`} className="btn-primary">
                  مشاهده / پیگیری
                </Link>
              </div>
              <FinalResultNote item={request} />
              {request.status === STATUSES.REVIEW_RESULT && allowNewRequestAfterFinal && allowRequestSubmit ? (
                <div className="flex justify-end">
                  <Link href="/app/request" className="btn-gold inline-flex">
                    ثبت درخواست جدید
                  </Link>
                </div>
              ) : null}
            </div>
          ) : allowRequestSubmit ? (
            <div className="flex justify-end pt-2">
              <Link href="/app/request" className="btn-gold inline-flex">
                ثبت درخواست
              </Link>
            </div>
          ) : (
            <p className="text-sm text-slate-500">ثبت درخواست انتقال فعلاً غیرفعال است.</p>
          )}
        </section>
      )}
    </div>
  );
}
