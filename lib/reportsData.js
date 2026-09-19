import { RESULT_LABELS, STATUSES, STATUS_LABELS, STATUS_USER_LABELS } from "@/lib/constants";
import { findRegion, findRegionByName, loadRegionMap, regionLabel } from "@/lib/regions";
import { timeSeriesGrouped } from "@/lib/timeSeries";
import Applicant from "@/models/Applicant";
import Category from "@/models/Category";
import Request from "@/models/Request";

function requestCategoryTitlesExpr() {
  return {
    $let: {
      vars: {
        fromArray: {
          $filter: {
            input: {
              $map: {
                input: { $ifNull: ["$categoryTitles", []] },
                as: "t",
                in: { $trim: { input: { $toString: "$$t" } } },
              },
            },
            as: "t",
            cond: { $ne: ["$$t", ""] },
          },
        },
        fromJoined: {
          $filter: {
            input: {
              $map: {
                input: { $split: [{ $ifNull: ["$categoryTitle", ""] }, "،"] },
                as: "t",
                in: { $trim: { input: "$$t" } },
              },
            },
            as: "t",
            cond: { $ne: ["$$t", ""] },
          },
        },
      },
      in: {
        $cond: [
          { $gt: [{ $size: "$$fromArray" }, 0] },
          "$$fromArray",
          {
            $cond: [{ $gt: [{ $size: "$$fromJoined" }, 0] }, "$$fromJoined", ["بدون دسته"]],
          },
        ],
      },
    },
  };
}

function pivotCategoryFinal(rows) {
  const statusSet = new Set();
  const byCat = new Map();
  for (const r of rows) {
    const categoryTitle = String(r._id?.categoryTitle || "").trim() || "بدون عنوان دسته";
    const finalStatus = String(r._id?.finalStatus || "").trim() || "نامشخص";
    statusSet.add(finalStatus);
    if (!byCat.has(categoryTitle)) {
      byCat.set(categoryTitle, { categoryTitle, counts: {}, total: 0 });
    }
    const row = byCat.get(categoryTitle);
    row.counts[finalStatus] = (row.counts[finalStatus] || 0) + r.count;
    row.total += r.count;
  }
  const statuses = [...statusSet].sort((a, b) => a.localeCompare(b, "fa"));
  const list = [...byCat.values()].sort(
    (a, b) => b.total - a.total || a.categoryTitle.localeCompare(b.categoryTitle, "fa")
  );
  const statusTotals = Object.fromEntries(
    statuses.map((s) => [s, list.reduce((n, row) => n + (row.counts[s] || 0), 0)])
  );
  return {
    statuses,
    rows: list,
    statusTotals,
    total: list.reduce((n, row) => n + row.total, 0),
  };
}

function requestOutcomeExpr() {
  return {
    $cond: [
      { $and: [{ $eq: ["$status", STATUSES.REVIEW_RESULT] }, { $eq: ["$result", "approved"] }] },
      "approved",
      {
        $cond: [
          { $and: [{ $eq: ["$status", STATUSES.REVIEW_RESULT] }, { $eq: ["$result", "rejected"] }] },
          "rejected",
          "inProgress",
        ],
      },
    ],
  };
}

function titleToGroupMap(categories) {
  const map = new Map();
  for (const c of categories || []) {
    const title = String(c.title || "").trim();
    const group = String(c.groupTitle || "").trim();
    if (title && group) map.set(title, group);
  }
  return map;
}

function reportKeyForTitle(title, groupMap) {
  const t = String(title || "").trim();
  if (!t) return "بدون دسته";
  return groupMap.get(t) || t;
}

function pivotCategoryOutcome(requests, categories) {
  const groupMap = titleToGroupMap(categories);
  const byGroup = new Map();
  for (const r of requests || []) {
    const titles = [
      ...new Set((r.titles || []).map((t) => String(t || "").trim()).filter(Boolean)),
    ];
    if (!titles.length) titles.push("بدون دسته");
    const keys = [...new Set(titles.map((t) => reportKeyForTitle(t, groupMap)))];
    const outcome = r.outcome || "inProgress";
    for (const key of keys) {
      if (!byGroup.has(key)) {
        byGroup.set(key, {
          _id: key,
          titles: new Set(),
          count: 0,
          approved: 0,
          rejected: 0,
          inProgress: 0,
        });
      }
      const row = byGroup.get(key);
      titles.filter((t) => reportKeyForTitle(t, groupMap) === key).forEach((t) => row.titles.add(t));
      row.count += 1;
      if (outcome === "approved") row.approved += 1;
      else if (outcome === "rejected") row.rejected += 1;
      else row.inProgress += 1;
    }
  }
  return [...byGroup.values()]
    .map((row) => ({
      ...row,
      titles: [...row.titles].sort((a, b) => a.localeCompare(b, "fa")),
    }))
    .sort((a, b) => b.count - a.count || String(a._id || "").localeCompare(String(b._id || ""), "fa"));
}

function requestChartKeyExpr() {
  return {
    $cond: [
      { $eq: ["$status", STATUSES.REVIEW_RESULT] },
      { $concat: ["result:", { $ifNull: ["$result", "unknown"] }] },
      "$status",
    ],
  };
}

export const REQUEST_CHART_GROUP_KEYS = [
  ...Object.values(STATUSES).filter((s) => s !== STATUSES.REVIEW_RESULT),
  "result:approved",
  "result:rejected",
];

export function reportChartKeyLabel(key) {
  if (String(key || "").startsWith("result:")) {
    const result = String(key).slice("result:".length);
    return RESULT_LABELS[result] || result;
  }
  return STATUS_USER_LABELS[key] || STATUS_LABELS[key] || key;
}

export async function buildReportsPayload() {
  const [byStatus, byResult, categoryRequests, applicantCategoryFinal, timeSeries, categories] = await Promise.all([
    Request.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    Request.aggregate([
      { $match: { status: STATUSES.REVIEW_RESULT } },
      { $group: { _id: "$result", count: { $sum: 1 } } },
    ]),
    Request.aggregate([
      { $project: { titles: requestCategoryTitlesExpr(), outcome: requestOutcomeExpr() } },
    ]),
    Applicant.aggregate([
      {
        $group: {
          _id: {
            categoryTitle: { $ifNull: ["$categoryTitle", ""] },
            finalStatus: { $ifNull: ["$finalStatus", ""] },
          },
          count: { $sum: 1 },
        },
      },
    ]),
    timeSeriesGrouped(Request, {}, requestChartKeyExpr(), { groupKeys: REQUEST_CHART_GROUP_KEYS }),
    Category.find().select("title groupTitle").lean(),
  ]);

  const approved = byResult.find((x) => x._id === "approved")?.count || 0;
  const rejected = byResult.find((x) => x._id === "rejected")?.count || 0;
  const byStatusMap = Object.fromEntries(byStatus.map((x) => [x._id, x.count]));
  const inquiryRows = await Request.aggregate([
    { $match: { status: STATUSES.INQUIRY_DISTRICT } },
    {
      $group: {
        _id: {
          code: { $ifNull: ["$assignedDistrictCode", ""] },
          name: { $ifNull: ["$assignedDistrictName", ""] },
        },
        count: { $sum: 1 },
      },
    },
    { $sort: { count: -1 } },
  ]);
  const regionMap = await loadRegionMap();
  const byInquiryDistrict = inquiryRows.map((r) => {
    const code = r._id.code || "";
    const region = findRegion(regionMap, code) || findRegionByName(regionMap, r._id.name);
    const districtCode = region?.districtCode || code;
    const districtName = region?.districtName || r._id.name || "";
    return {
      districtCode,
      districtName,
      label: region
        ? regionLabel(region)
        : [districtCode, districtName].filter(Boolean).join(" — ") || "نامشخص",
      count: r.count,
    };
  });
  const inquiryTotal = byInquiryDistrict.reduce((n, r) => n + r.count, 0);
  const sortedCategory = pivotCategoryOutcome(categoryRequests, categories);

  return {
    total: await Request.countDocuments(),
    applicantTotal: await Applicant.countDocuments(),
    approved,
    rejected,
    inquiryTotal,
    byStatus: Object.values(STATUSES).map((status) => ({
      status,
      label: STATUS_LABELS[status] || status,
      count: byStatusMap[status] || 0,
      ...(status === STATUSES.REVIEW_RESULT ? { approved, rejected } : {}),
    })),
    byResult,
    byCategory: sortedCategory,
    byInquiryDistrict,
    byApplicantCategoryFinal: pivotCategoryFinal(applicantCategoryFinal),
    timeSeries,
  };
}
