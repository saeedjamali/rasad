import { RESULT_LABELS } from "@/lib/constants";
import { REQUEST_CHART_GROUP_KEYS, reportChartKeyLabel } from "@/lib/reportsData";

function pct(count, total) {
  if (!total) return "0%";
  const p = Math.round((count / total) * 1000) / 10;
  return `${Number.isInteger(p) ? p : p.toFixed(1)}%`;
}

function timeSeriesRows(items) {
  return (items || []).map((it) => {
    const row = {
      دوره: it.label || "",
      جمع: it.count || 0,
    };
    for (const key of REQUEST_CHART_GROUP_KEYS) {
      row[reportChartKeyLabel(key)] = it.counts?.[key] || 0;
    }
    return row;
  });
}

export function reportsToSheets(data) {
  const total = data?.total || 0;
  const inquiryTotal = data?.inquiryTotal || 0;
  const approved = data?.approved || 0;
  const rejected = data?.rejected || 0;
  const closed = approved + rejected;
  const applicant = data?.byApplicantCategoryFinal || {};
  const applicantStatuses = applicant.statuses || [];

  return [
    {
      name: "خلاصه",
      rows: [
        { شاخص: "کل درخواست‌ها", مقدار: total, درصد: pct(total, total) },
        { شاخص: "در انتظار استعلام منطقه", مقدار: inquiryTotal, درصد: pct(inquiryTotal, total) },
        { شاخص: "بررسی شده", مقدار: closed, درصد: pct(closed, total) },
        { شاخص: RESULT_LABELS.approved, مقدار: approved, درصد: pct(approved, total) },
        { شاخص: RESULT_LABELS.rejected, مقدار: rejected, درصد: pct(rejected, total) },
        { شاخص: "متقاضیان", مقدار: data?.applicantTotal || 0, درصد: "" },
      ],
    },
    {
      name: "روند روزانه",
      rows: timeSeriesRows(data?.timeSeries?.daily),
    },
    {
      name: "روند ماهانه",
      rows: timeSeriesRows(data?.timeSeries?.monthly),
    },
    {
      name: "گردش کار",
      rows: (data?.byStatus || []).map((s) => ({
        وضعیت: s.label,
        تعداد: s.count || 0,
        درصد: pct(s.count || 0, total),
      })),
    },
    {
      name: "استعلام منطقه",
      rows: (data?.byInquiryDistrict || []).map((s) => ({
        منطقه: s.label,
        "کد منطقه": s.districtCode || "",
        تعداد: s.count || 0,
        درصد: pct(s.count || 0, inquiryTotal),
      })),
    },
    {
      name: "نتیجه نهایی",
      rows: (data?.byResult || []).map((s) => ({
        نتیجه: RESULT_LABELS[s._id] || s._id || "—",
        تعداد: s.count || 0,
        درصد: pct(s.count || 0, closed),
      })),
    },
    {
      name: "دسته بندی درخواست",
      rows: (data?.byCategory || []).map((s) => ({
        "گروه / دسته": s._id || "—",
        "دسته‌های عضو": (s.titles || []).join("، "),
        تعداد: s.count || 0,
        "تایید درخواست": s.approved || 0,
        "درصد تایید": pct(s.approved || 0, s.count),
        "رد درخواست": s.rejected || 0,
        "درصد رد": pct(s.rejected || 0, s.count),
        "در حال رسیدگی": s.inProgress || 0,
        "درصد رسیدگی": pct(s.inProgress || 0, s.count),
        "درصد از کل درخواست‌ها": pct(s.count || 0, total),
      })),
    },
    {
      name: "متقاضیان دسته",
      rows: [
        ...(applicant.rows || []).map((row) => {
          const out = { "عنوان دسته‌بندی": row.categoryTitle };
          for (const s of applicantStatuses) out[s] = row.counts?.[s] || 0;
          out["جمع"] = row.total || 0;
          out["درصد"] = pct(row.total || 0, applicant.total);
          return out;
        }),
        applicant.rows?.length
          ? {
              "عنوان دسته‌بندی": "جمع",
              ...Object.fromEntries(applicantStatuses.map((s) => [s, applicant.statusTotals?.[s] || 0])),
              جمع: applicant.total || 0,
              درصد: pct(applicant.total || 0, applicant.total),
            }
          : null,
      ].filter(Boolean),
    },
  ];
}
