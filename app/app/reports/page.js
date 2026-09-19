"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import Pagination, { useClientPaging } from "@/components/Pagination";
import {
  ChartCapture,
  CollapsibleHBarList,
  DonutChart,
  formatPercent,
  HBarList,
  PeriodBarChart,
  ReportSection,
  STATUS_COLORS,
  usedChartSeries,
} from "@/components/ReportVisuals";
import ReportLookup from "@/components/ReportLookup";
import { downloadChartPng, downloadChartsPng } from "@/lib/chartImage";
import { REPORT_STATS_ROLES, RESULT_LABELS, STATUSES, STATUS_USER_LABELS } from "@/lib/constants";
import { toFaDigits } from "@/lib/dates";

function ChartImageButton({ onClick, busy, children = "دریافت تصویر" }) {
  return (
    <button type="button" className="btn-outline text-sm" onClick={onClick} disabled={busy}>
      {busy ? "در حال تهیه..." : children}
    </button>
  );
}

function ReportTable({ columns, rows, rowKey, cells, empty = "موردی یافت نشد" }) {
  const paging = useClientPaging(rows || []);
  return (
    <div>
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(paging.slice || []).length ? (
              paging.slice.map((row, i) => (
                <tr key={rowKey(row, i)}>
                  {cells(row).map((cell, j) => (
                    <td key={j}>{cell}</td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={columns.length}>{empty}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pagination
        page={paging.page}
        pages={paging.pages}
        total={paging.total}
        limit={paging.limit}
        onPage={paging.onPage}
        onLimit={paging.onLimit}
      />
    </div>
  );
}

function ApplicantCategoryFinalTable({ data }) {
  const statuses = data?.statuses || [];
  const paging = useClientPaging(data?.rows || []);
  const total = data?.total || 0;
  return (
    <div>
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>عنوان دسته‌بندی</th>
              {statuses.map((s) => (
                <th key={s}>{s}</th>
              ))}
              <th>جمع</th>
              <th>درصد</th>
            </tr>
          </thead>
          <tbody>
            {paging.slice.map((row) => (
              <tr key={row.categoryTitle}>
                <td>{row.categoryTitle}</td>
                {statuses.map((s) => (
                  <td key={s}>{toFaDigits(row.counts?.[s] || 0)}</td>
                ))}
                <td className="font-medium">{toFaDigits(row.total)}</td>
                <td>{formatPercent(row.total, total)}</td>
              </tr>
            ))}
            {data?.rows?.length ? (
              <tr className="bg-slate-50 font-medium">
                <td>جمع</td>
                {statuses.map((s) => (
                  <td key={s}>{toFaDigits(data.statusTotals?.[s] || 0)}</td>
                ))}
                <td>{toFaDigits(data.total)}</td>
                <td>{formatPercent(data.total, total)}</td>
              </tr>
            ) : (
              <tr>
                <td colSpan={Math.max(3, statuses.length + 3)}>موردی یافت نشد</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pagination
        page={paging.page}
        pages={paging.pages}
        total={paging.total}
        limit={paging.limit}
        onPage={paging.onPage}
        onLimit={paging.onLimit}
      />
    </div>
  );
}

function StatCard({ label, value, hint, children }) {
  return (
    <div className="card p-4">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-2xl font-bold mt-1">{toFaDigits(value ?? 0)}</div>
      {hint ? <div className="text-xs text-slate-500 mt-1">{hint}</div> : null}
      {children}
    </div>
  );
}

export default function ReportsPage() {
  const [data, setData] = useState(null);
  const [canLookup, setCanLookup] = useState(false);
  const [canStats, setCanStats] = useState(false);
  const [ready, setReady] = useState(false);
  const [exportBusy, setExportBusy] = useState("");
  const [exportError, setExportError] = useState("");
  const [inquiryExpanded, setInquiryExpanded] = useState(false);
  const [trendPeriod, setTrendPeriod] = useState("daily");

  useEffect(() => {
    Promise.all([api("/api/auth/me"), api("/api/settings")])
      .then(([me, s]) => {
        const role = me.user?.activeRole;
        const lookup = Boolean(s.settings?.allowReportLookup?.[role]);
        const statsOk = REPORT_STATS_ROLES.includes(role);
        setCanLookup(lookup);
        setCanStats(statsOk);
        if (statsOk) return api("/api/reports").then(setData);
        setData(null);
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  if (!ready) return <p>در حال بارگذاری...</p>;
  if (!canStats && !canLookup) {
    return <p className="text-sm text-slate-600">دسترسی به گزارش‌ها برای نقش فعلی شما فعال نیست.</p>;
  }
  if (canStats && !data) return <p>در حال بارگذاری...</p>;

  const total = data?.total || 0;
  const inquiryTotal = data?.inquiryTotal ?? 0;
  const closed = (data?.approved || 0) + (data?.rejected || 0);
  const byStatusItems = (data?.byStatus || [])
    .filter((s) => s.count > 0)
    .map((s) => ({
      key: s.status,
      label: s.label,
      count: s.count,
      color: STATUS_COLORS[s.status] || "#0f3d5f",
    }));
  const resultSlices = [
    { key: "approved", label: RESULT_LABELS.approved, count: data?.approved || 0, color: "#059669" },
    { key: "rejected", label: RESULT_LABELS.rejected, count: data?.rejected || 0, color: "#dc2626" },
  ].filter((s) => s.count > 0);
  const categoryItems = (data?.byCategory || []).map((s) => ({
    key: s._id || "empty",
    label: s._id || "بدون دسته",
    count: s.count,
  }));
  const inquiryItems = (data?.byInquiryDistrict || []).map((s) => ({
    key: s.districtCode || s.label,
    label: s.label,
    count: s.count,
    color: "#4f46e5",
  }));
  const busy = Boolean(exportBusy);
  const statusChartSeries = usedChartSeries(
    [
      ...Object.values(STATUSES)
        .filter((s) => s !== STATUSES.REVIEW_RESULT)
        .map((s) => ({
          key: s,
          label: STATUS_USER_LABELS[s] || s,
          color: STATUS_COLORS[s] || "#0f3d5f",
        })),
      { key: "result:approved", label: RESULT_LABELS.approved, color: "#059669" },
      { key: "result:rejected", label: RESULT_LABELS.rejected, color: "#dc2626" },
    ],
    data?.timeSeries?.daily,
    data?.timeSeries?.monthly
  );

  function chartSpecs() {
    return {
      trendDaily: {
        type: "stacked",
        filename: "gozaresh-ravand-rozane.png",
        title: "روند ثبت درخواست‌ها — روزانه",
        items: data?.timeSeries?.daily,
        series: statusChartSeries,
      },
      trendMonthly: {
        type: "stacked",
        filename: "gozaresh-ravand-mahane.png",
        title: "روند ثبت درخواست‌ها — ماهانه",
        items: data?.timeSeries?.monthly,
        series: statusChartSeries,
      },
      workflow: {
        type: "hbars",
        filename: "gozaresh-gardesh-kar.png",
        title: "گردش کار / وضعیت",
        items: byStatusItems,
        total,
      },
      inquiry: {
        type: "hbars",
        filename: "gozaresh-estelam-mantaghe.png",
        title: "استعلام از منطقه",
        subtitle: `جمع در انتظار استعلام: ${toFaDigits(inquiryTotal)}${
          total ? ` (${formatPercent(inquiryTotal, total)} از کل)` : ""
        }`,
        items: inquiryItems,
        total: inquiryTotal,
      },
      result: {
        type: "donut",
        filename: "gozaresh-natije-nahayi.png",
        title: "نتیجه نهایی (تایید / رد)",
        slices: resultSlices,
        total: closed,
      },
      category: {
        type: "hbars",
        filename: "gozaresh-dastebandi.png",
        title: "دسته‌بندی درخواست‌ها",
        items: categoryItems,
        total,
        maxItems: 8,
      },
    };
  }

  async function captureChart(key, spec) {
    setExportError("");
    setExportBusy(key);
    try {
      await downloadChartPng(spec);
    } catch (err) {
      console.error(err);
      setExportError("تهیه تصویر نمودار انجام نشد. دوباره تلاش کنید.");
    } finally {
      setExportBusy("");
    }
  }

  async function captureAllCharts() {
    setExportError("");
    setExportBusy("all");
    try {
      const charts = chartSpecs();
      await downloadChartsPng([
        charts.trendDaily,
        charts.trendMonthly,
        charts.workflow,
        charts.inquiry,
        charts.result,
        charts.category,
      ]);
    } catch (err) {
      console.error(err);
      setExportError("تهیه تصویر نمودارها انجام نشد. دوباره تلاش کنید.");
    } finally {
      setExportBusy("");
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">گزارش وضعیت درخواست‌ها</h1>
          <p className="text-sm text-slate-500 mt-1">نمای کلی گردش کار، استعلام مناطق و نتیجه نهایی</p>
        </div>
        {canStats && data ? (
          <div className="flex flex-wrap gap-2">
            <a className="btn-outline" href="/api/reports/export">
              دریافت اکسل
            </a>
            <ChartImageButton busy={busy} onClick={captureAllCharts}>
              دریافت تصاویر نمودارها
            </ChartImageButton>
          </div>
        ) : null}
      </div>
      {exportError ? <p className="text-sm text-red-600">{exportError}</p> : null}

      {canLookup ? <ReportLookup /> : null}

      {canStats && data ? (
        <>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="کل درخواست‌ها" value={total} />
        <StatCard
          label="در انتظار استعلام منطقه"
          value={inquiryTotal}
          hint={total ? `${formatPercent(inquiryTotal, total)} از کل درخواست‌ها` : null}
        />
        <StatCard
          label="بررسی شده"
          value={closed}
          hint={total ? `${formatPercent(closed, total)} از کل درخواست‌ها` : null}
        >
          <div className="mt-2 flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 font-medium">
              تایید: {toFaDigits(data.approved || 0)}
            </span>
            <span className="rounded-full bg-red-100 text-red-800 px-2 py-0.5 font-medium">
              رد: {toFaDigits(data.rejected || 0)}
            </span>
          </div>
        </StatCard>
        <StatCard
          label="متقاضیان"
          value={data.applicantTotal ?? 0}
        />
      </div>

      <ReportSection
        title="روند ثبت درخواست‌ها"
        description="نمودار میله‌ای روزانه (۳۰ روز) و ماهانه (۱۲ ماه شمسی) بر اساس تاریخ ثبت؛ رنگ هر بخش وضعیت فعلی پرونده است"
        accent="border-s-sky-600"
        actions={
          <ChartImageButton
            busy={busy}
            onClick={() =>
              captureChart("trend", trendPeriod === "monthly" ? chartSpecs().trendMonthly : chartSpecs().trendDaily)
            }
          />
        }
      >
        <ChartCapture>
          <PeriodBarChart
            daily={data.timeSeries?.daily}
            monthly={data.timeSeries?.monthly}
            series={statusChartSeries}
            period={trendPeriod}
            onPeriodChange={setTrendPeriod}
          />
        </ChartCapture>
      </ReportSection>

      <ReportSection
        title="گردش کار / وضعیت"
        description="توزیع درخواست‌ها در هر مرحله از فرایند رسیدگی"
        accent="border-s-[#0f3d5f]"
        actions={
          <ChartImageButton
            busy={busy}
            onClick={() => captureChart("workflow", chartSpecs().workflow)}
          />
        }
      >
        <ChartCapture>
          <HBarList items={byStatusItems} total={total} />
        </ChartCapture>
        <ReportTable
          columns={["وضعیت", "تعداد", "درصد"]}
          rows={data.byStatus}
          rowKey={(s) => s.status}
          cells={(s) => [s.label, toFaDigits(s.count), formatPercent(s.count, total)]}
        />
      </ReportSection>

      <ReportSection
        title="استعلام از منطقه"
        description="پرونده‌هایی که همین حالا در انتظار پاسخ کارشناس انتقالات منطقه هستند؛ به تفکیک منطقه استعلام‌شده"
        accent="border-s-indigo-600"
        actions={
          <ChartImageButton
            busy={busy}
            onClick={() => captureChart("inquiry", chartSpecs().inquiry)}
          />
        }
      >
        <ChartCapture>
          <p className="text-sm text-slate-600">
            جمع در انتظار استعلام: <b>{toFaDigits(inquiryTotal)}</b>
            {total ? <span className="text-slate-500"> ({formatPercent(inquiryTotal, total)} از کل)</span> : null}
          </p>
          {inquiryItems.length ? (
            <CollapsibleHBarList
              items={inquiryItems}
              total={inquiryTotal}
              expanded={inquiryExpanded}
              onExpandedChange={setInquiryExpanded}
            />
          ) : null}
        </ChartCapture>
        <ReportTable
          columns={["منطقه", "تعداد پرونده", "درصد از استعلام‌ها"]}
          rows={data.byInquiryDistrict}
          rowKey={(s) => s.districtCode || s.label}
          cells={(s) => [s.label, toFaDigits(s.count), formatPercent(s.count, inquiryTotal)]}
          empty="الان هیچ پرونده‌ای در انتظار استعلام منطقه نیست"
        />
      </ReportSection>

      <ReportSection
        title="نتیجه نهایی (تایید / رد)"
        description="فقط درخواست‌هایی که به مرحله بررسی نهایی رسیده‌اند"
        accent="border-s-emerald-600"
        actions={
          <ChartImageButton
            busy={busy}
            onClick={() => captureChart("result", chartSpecs().result)}
          />
        }
      >
        <ChartCapture>
          {resultSlices.length ? (
            <DonutChart slices={resultSlices} total={closed} />
          ) : (
            <p className="text-sm text-slate-500">هنوز پرونده‌ای به بررسی نهایی نرسیده است.</p>
          )}
        </ChartCapture>
        <ReportTable
          columns={["نتیجه", "تعداد", "درصد"]}
          rows={data.byResult}
          rowKey={(s) => s._id || "empty"}
          cells={(s) => [
            RESULT_LABELS[s._id] || s._id || "—",
            toFaDigits(s.count),
            formatPercent(s.count, closed),
          ]}
        />
      </ReportSection>

      <ReportSection
        title="دسته‌بندی درخواست‌ها"
        description="آمار بر اساس گروه دسته است؛ دسته‌هایی که گروه یکسان دارند با هم جمع می‌شوند. اگر درخواستی چند دسته از یک گروه را انتخاب کرده باشد، در آن گروه فقط یک‌بار شمرده می‌شود. دسته‌بدون گروه با همان عنوان جداگانه می‌آید."
        accent="border-s-[#c9a227]"
        actions={
          <ChartImageButton
            busy={busy}
            onClick={() => captureChart("category", chartSpecs().category)}
          />
        }
      >
        <ChartCapture>
          <HBarList items={categoryItems} total={total} maxItems={8} />
        </ChartCapture>
        <ReportTable
          columns={["گروه / دسته", "تعداد", "تایید درخواست", "رد درخواست", "در حال رسیدگی", "درصد از کل درخواست‌ها"]}
          rows={data.byCategory}
          rowKey={(s) => s._id || "empty"}
          cells={(s) => [
            <div key="label">
              <div>{s._id || "—"}</div>
              {Array.isArray(s.titles) && (s.titles.length > 1 || (s.titles[0] && s.titles[0] !== s._id)) ? (
                <div className="text-xs text-slate-500 mt-0.5">{s.titles.join("، ")}</div>
              ) : null}
            </div>,
            toFaDigits(s.count),
            `${toFaDigits(s.approved || 0)} (${formatPercent(s.approved || 0, s.count)})`,
            `${toFaDigits(s.rejected || 0)} (${formatPercent(s.rejected || 0, s.count)})`,
            `${toFaDigits(s.inProgress || 0)} (${formatPercent(s.inProgress || 0, s.count)})`,
            formatPercent(s.count, total),
          ]}
        />
      </ReportSection>

      <div>
        <h1 className="text-2xl font-bold">گزارش متقاضیان</h1>
        <p className="text-sm text-slate-500 mt-1">ترکیب دسته‌بندی و وضعیت نهایی در فهرست متقاضیان</p>
      </div>
      <ReportSection
        title="متقاضیان بر اساس عنوان دسته‌بندی و وضعیت نهایی"
        description={`کل متقاضیان: ${toFaDigits(data.applicantTotal ?? 0)}`}
        accent="border-s-slate-500"
      >
        <ApplicantCategoryFinalTable data={data.byApplicantCategoryFinal} />
      </ReportSection>
        </>
      ) : null}
    </div>
  );
}
