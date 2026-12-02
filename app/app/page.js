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
import { formatDayTitle, tehranNow } from "@/lib/careRules";
import { CareGuide, CareWeekReport } from "@/components/CareManagerHelp";
import { CountUp, SummaryBlock } from "@/components/CareSummary";
import { applicantRegionValue } from "@/components/RegionSelect";

const fieldLabel = Object.fromEntries(APPLICANT_FIELDS);
const mainFieldSet = new Set(PERSONNEL_MAIN_FIELDS);
const detailGroups = APPLICANT_EXTRA_GROUPS.map((group) => ({
  ...group,
  keys: group.keys.filter(
    (k) => PERSONNEL_VISIBLE_FIELDS.includes(k) && !mainFieldSet.has(k),
  ),
})).filter((group) => group.keys.length);

function careDayLabel(dayKey) {
  return toFaDigits(formatDayTitle(dayKey || tehranNow().dayKey));
}

function CareReportLoading() {
  const [width, setWidth] = useState(8);
  useEffect(() => {
    const start = performance.now();
    let frame = 0;
    const step = (now) => {
      const elapsed = (now - start) / 1000;
      setWidth(Math.min(92, 8 + (1 - Math.exp(-elapsed / 2.2)) * 84));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <div className="space-y-3 py-8" role="status" aria-live="polite">
      <p className="text-center text-sm font-medium text-slate-700">
        در حال آماده‌سازی گزارش روز جاری
      </p>
      <div className="mx-auto h-2.5 max-w-md overflow-hidden rounded-full bg-emerald-100">
        <div
          className="h-full rounded-full bg-gradient-to-l from-emerald-600 to-cyan-400"
          style={{ width: `${width}%` }}
        />
      </div>
    </div>
  );
}

function CareHomeCard({ dayKey, loading, error, note, open = true, onToggle, children }) {
  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 bg-gradient-to-l from-emerald-700 via-teal-600 to-cyan-600 px-5 py-4 text-white">
        <button type="button" className="min-w-0 flex-1 text-right" onClick={onToggle} aria-expanded={open}>
          <h2 className="font-bold text-lg">
            گزارش فرم آماری دستورالعمل موقت کنترل، پیشگیری و مراقبت
          </h2>
          <p className="mt-1 text-sm text-white/90">
            {note ? `${note}، ` : ""}گزارش روز جاری، {careDayLabel(dayKey)}
          </p>
        </button>
        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/app/care-forms"
            className="rounded-lg bg-white px-3 py-2 text-sm font-medium text-emerald-800 shadow-sm"
            onClick={(event) => event.stopPropagation()}
          >
            مشاهده جزئیات
          </Link>
          <button type="button" className="rounded-lg border border-white/70 px-3 py-2 text-sm" onClick={onToggle}>
            {open ? "بستن" : "باز کردن"}
          </button>
        </div>
      </div>
      {open ? (
        <div className="p-5">
          {loading ? (
            <CareReportLoading />
          ) : error ? (
            <p className="text-sm text-red-700">{error}</p>
          ) : (
            children
          )}
        </div>
      ) : null}
    </section>
  );
}

function CareCount({ value, delay = 0 }) {
  const raw = String(value ?? "");
  const match = raw.match(/^(\d+(?:\.\d+)?)(.*)$/);
  if (!match) return toFaDigits(raw);
  return (
    <>
      <CountUp
        value={Number(match[1])}
        decimals={match[1].includes(".") ? 1 : 0}
        delay={delay}
      />
      {toFaDigits(match[2])}
    </>
  );
}

function FieldCard({ fieldKey, applicant }) {
  return (
    <div className="card p-3">
      <div className="text-xs text-slate-500">{fieldLabel[fieldKey]}</div>
      <div className="mt-1">
        {applicantRegionValue(applicant, fieldKey) || "—"}
      </div>
    </div>
  );
}

export default function AppHome() {
  const [me, setMe] = useState(null);
  const [applicant, setApplicant] = useState(null);
  const [news, setNews] = useState([]);
  const [request, setRequest] = useState(null);
  const [allowNewRequestAfterFinal, setAllowNewRequestAfterFinal] =
    useState(false);
  const [allowRequestSubmit, setAllowRequestSubmit] = useState(true);
  const [reports, setReports] = useState(null);
  const [visits, setVisits] = useState(null);
  const [showDetails, setShowDetails] = useState(false);
  const [careSummary, setCareSummary] = useState(null);
  const [province, setProvince] = useState(null);
  const [careLoad, setCareLoad] = useState("idle");
  const [services, setServices] = useState([]);
  const [openReport, setOpenReport] = useState("");
  const [reportChosen, setReportChosen] = useState(false);

  useEffect(() => {
    api("/api/auth/me").then((d) => {
      setMe(d.user);
      const roleName = d.user?.activeRole;
      api("/api/status")
        .then((st) => {
          const list = st.services || [];
          setServices(list);
          const transferOn = list.some(
            (item) => item.kind === "transfer" && item.enabled !== false,
          );
          const careOn = list.some(
            (item) => item.kind === "care" && item.enabled !== false,
          );
          if (
            transferOn &&
            [
              "hr_manager",
              "director_general",
              "admin",
              "province_transfer",
            ].includes(roleName)
          ) {
            api("/api/reports")
              .then(setReports)
              .catch(() => {});
          }
          if (careOn && ["director_general", "admin"].includes(roleName)) {
            setCareLoad("loading");
            api("/api/care-forms?scope=province")
              .then((data) => {
                setProvince(data);
                setCareLoad(data?.report ? "ready" : "error");
              })
              .catch(() => setCareLoad("error"));
          } else if (careOn && roleName === "district_head") {
            setCareLoad("loading");
            api("/api/care-forms?scope=home")
              .then((data) => {
                setCareSummary(data);
                setCareLoad(
                  data?.provinceHome?.showSummary
                    ? data?.summary
                      ? "ready"
                      : "error"
                    : "off",
                );
              })
              .catch(() => setCareLoad("error"));
          } else if (careOn && roleName === "org_unit_manager") {
            setCareLoad("loading");
            api("/api/care-forms?scope=home")
              .then((data) => {
                setCareSummary(data);
                setCareLoad(data?.cards?.length ? "ready" : "error");
              })
              .catch(() => setCareLoad("error"));
          }
        })
        .catch(() => {});
      if (d.user?.roles?.includes("personnel") || roleName === "personnel") {
        api("/api/applicants/me").then((a) => setApplicant(a.item));
        api("/api/requests").then((r) => {
          const items = r.list || [];
          setRequest(
            items.find((x) => x.status !== STATUSES.REVIEW_RESULT) ||
              items[0] ||
              null,
          );
          setAllowNewRequestAfterFinal(Boolean(r.allowNewRequestAfterFinal));
          setAllowRequestSubmit(r.allowRequestSubmit !== false);
        });
      }
    });
    api("/api/announcements").then((d) => setNews(d.list || []));
    api("/api/visits")
      .then(setVisits)
      .catch(() => {});
  }, []);

  const role = me?.activeRole;
  const isPersonnel = role === "personnel";
  const visibleReportIds = services
    .filter((item) => item.enabled !== false)
    .filter((service) => {
      if (service.kind === "transfer" && reports) return true;
      if (service.kind === "care" && careLoad !== "idle" && careLoad !== "off") return true;
      return false;
    })
    .map((service) => service.id);
  const activeReportId = reportChosen ? openReport : visibleReportIds[0] || "";
  function toggleReport(id) {
    const active = reportChosen ? openReport : visibleReportIds[0] || "";
    setReportChosen(true);
    setOpenReport(active === id ? "" : id);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">صفحه اصلی</h1>
          <p className="text-slate-500 text-sm">
            سامانه رصد و پایش درخواست‌ها
          </p>
        </div>
        {visits ? (
          <VisitStatsChips
            opsToday={visits.opsToday}
            opsTotal={visits.opsTotal}
            activeUsers={visits.activeUsers}
          />
        ) : null}
      </div>

      {services
        .filter((item) => item.enabled !== false)
        .map((service) => {
          if (service.kind === "transfer" && reports)
            return <HomeReports key={service.id} reports={reports} open={activeReportId === service.id} onToggle={() => toggleReport(service.id)} />;
          if (
            service.kind === "care" &&
            careLoad !== "idle" &&
            careLoad !== "off"
          ) {
            if (province?.report) {
              const report = province.report;
              return (
                <CareHomeCard
                  key={service.id}
                  dayKey={report.dayKey}
                  note="خلاصه استان"
                  open={activeReportId === service.id}
                  onToggle={() => toggleReport(service.id)}
                >
                  <SummaryBlock
                    title="خلاصه استان"
                    report={report}
                    care={report.care}
                    total={report.total}
                    regionWaiting={report.warningDistricts}
                    regionDone={report.confirmedDistricts}
                    dayKey={report.dayKey}
                  />
                </CareHomeCard>
              );
            }
            if (careSummary?.summary) {
              const summary = careSummary.summary;
              const parts = careSummary.provinceHome || {};
              return (
                <CareHomeCard
                  key={service.id}
                  dayKey={summary.dayKey}
                  note="خلاصه منطقه"
                  open={activeReportId === service.id}
                  onToggle={() => toggleReport(service.id)}
                >
                  <SummaryBlock
                    title="خلاصه منطقه"
                    report={summary}
                    care={summary.care}
                    total={summary.total}
                    regionWaiting={summary.regionWaiting}
                    regionDone={summary.regionDone}
                    dayKey={summary.dayKey}
                    parts={{
                      class: parts.class,
                      school: parts.school,
                      region: parts.region,
                    }}
                    lists={false}
                  />
                </CareHomeCard>
              );
            }
            if (careSummary?.cards?.length) {
              return (
                <CareHomeCard key={service.id} dayKey={careSummary.today} open={activeReportId === service.id} onToggle={() => toggleReport(service.id)}>
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                      {careSummary.cards.map((card, index) => (
                        <div
                          key={card.label}
                          className="rounded-xl border border-emerald-100 bg-white p-3"
                        >
                          <div className="text-xs text-slate-500">
                            {card.label}
                          </div>
                          <div className="mt-1 text-xl font-bold tabular-nums">
                            <CareCount value={card.value} delay={index * 80} />
                          </div>
                        </div>
                      ))}
                    </div>
                    {role === "org_unit_manager" ? (
                      <div className="space-y-3">
                        <CareGuide
                          title="راهنمای ثبت فرم آماری دستورالعمل موقت کنترل، پیشگیری و مراقبت"
                          morningDeadline={careSummary.rules?.morningDeadline}
                          afternoonDeadline={
                            careSummary.rules?.afternoonDeadline
                          }
                        />
                        <div className="rounded-xl border border-slate-200 p-3">
                          <CareWeekReport week={careSummary.week || []} />
                        </div>
                      </div>
                    ) : null}
                  </div>
                </CareHomeCard>
              );
            }
            return (
              <CareHomeCard
                key={service.id}
                loading={careLoad === "loading"}
                error={careLoad === "error" ? "گزارش روز جاری آماده نشد." : ""}
                open={activeReportId === service.id}
                onToggle={() => toggleReport(service.id)}
              />
            );
          }
          return null;
        })}

      {news.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-bold">اطلاعیه‌ها</h2>
          {news.map((n) => (
            <div key={n._id} className="card p-4 border-r-4 border-r-[#c9a227]">
              <div className="font-medium">{n.title}</div>
              <AnnouncementDates item={n} />
              <p className="text-xs text-slate-500 mt-0.5">
                مخاطب:{" "}
                {!n.roles?.length
                  ? "همه نقش‌ها"
                  : n.roles.map((r) => ROLE_LABELS[r] || r).join("، ")}
              </p>
              <p className="text-sm text-slate-600 mt-1 whitespace-pre-wrap">
                {n.body}
              </p>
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
            <div className="card p-4 text-sm">
              رکورد متقاضی برای این کد پرسنلی یافت نشد.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid md:grid-cols-3 gap-3">
                {PERSONNEL_MAIN_FIELDS.map((k) => (
                  <FieldCard key={k} fieldKey={k} applicant={applicant} />
                ))}
              </div>
              <div>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => setShowDetails((v) => !v)}
                >
                  {showDetails ? "بستن جزئیات" : "مشاهده جزئیات"}
                </button>
                {showDetails ? (
                  <div className="mt-4 space-y-5">
                    {detailGroups.map((group) => (
                      <div key={group.title}>
                        <h3 className="text-sm font-medium text-slate-600 mb-2">
                          {group.title}
                        </h3>
                        <div className="grid md:grid-cols-3 gap-3">
                          {group.keys.map((k) => (
                            <FieldCard
                              key={k}
                              fieldKey={k}
                              applicant={applicant}
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 mt-2">
                    جنسیت، وضعیت تاهل، نوع استخدام و بقیه فیلدها در جزئیات
                    هستند.
                  </p>
                )}
              </div>
            </div>
          )}

          {request ? (
            <div className="card p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium">
                    {request.title ||
                      `گردش کار درخواست ${request.trackingCode}`}
                  </div>
                  {request.title ? (
                    <div className="text-xs text-slate-500">
                      کد پیگیری: {request.trackingCode}
                    </div>
                  ) : null}
                  <StatusBadge
                    status={request.status}
                    result={request.result}
                    forUser
                  />
                  <div className="mt-2">
                    <CategoryBadges item={request} compact />
                  </div>
                </div>
                <Link href={`/app/request`} className="btn-primary">
                  مشاهده / پیگیری
                </Link>
              </div>
              <FinalResultNote item={request} />
              {request.status === STATUSES.REVIEW_RESULT &&
              allowNewRequestAfterFinal &&
              allowRequestSubmit ? (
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
            <p className="text-sm text-slate-500">
              ثبت درخواست انتقال فعلاً غیرفعال است.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
