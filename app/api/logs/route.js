import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { json } from "@/lib/http";
import { LOG_SECTIONS, ROLES, ROLE_LABELS } from "@/lib/constants";
import AuditLog from "@/models/AuditLog";
import RequestLog from "@/models/RequestLog";
import Request from "@/models/Request";
import { findPaged, parsePaging } from "@/lib/pagination";
import { logSearchFilter, fillActorMobiles } from "@/lib/logging";
import { escapeRegex, toEnglishDigits } from "@/lib/identity";
import { startOfTehranDay, timeSeriesForModel } from "@/lib/timeSeries";
import { mapLatestActiveSessions, visitSummary } from "@/lib/sessions";
import User from "@/models/User";

async function buildFilter(type, q) {
  const filter = logSearchFilter(q, type);
  if (q && type === "request") {
    const requests = await Request.find({
      trackingCode: new RegExp(escapeRegex(q), "i"),
    })
      .select("_id")
      .limit(50)
      .lean();
    if (requests.length) {
      filter.$or = [...(filter.$or || []), { requestId: { $in: requests.map((r) => r._id) } }];
    }
  }
  if (q) {
    const actors = await User.find({ mobile: new RegExp(escapeRegex(q), "i") })
      .select("_id")
      .limit(50)
      .lean();
    if (actors.length) {
      filter.$or = [...(filter.$or || []), { actorUserId: { $in: actors.map((u) => u._id) } }];
    }
  }
  return filter;
}

async function actionStats(Model, filter) {
  const match = Object.keys(filter).length ? [{ $match: filter }] : [];
  const today = startOfTehranDay();
  const todayFilter = Object.keys(filter).length
    ? { $and: [filter, { createdAt: { $gte: today } }] }
    : { createdAt: { $gte: today } };

  const [byAction, todayCount, unique, timeSeries] = await Promise.all([
    Model.aggregate([
      ...match,
      { $group: { _id: { $ifNull: ["$action", ""] }, count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Model.countDocuments(todayFilter),
    Model.aggregate([
      ...match,
      {
        $group: {
          _id: null,
          codes: { $addToSet: "$actorPersonnelCode" },
        },
      },
    ]),
    timeSeriesForModel(Model, filter),
  ]);

  const codes = (unique[0]?.codes || []).filter(Boolean);
  return {
    today: todayCount,
    users: codes.length,
    byAction: byAction.map((row) => ({ action: row._id || "", count: row.count })),
    timeSeries,
  };
}

export async function GET(req) {
  const { error } = await requireUser([ROLES.admin]);
  if (error) return error;
  await connectDB();
  const sp = new URL(req.url).searchParams;
  const type = sp.get("type") || "audit";
  const q = toEnglishDigits(sp.get("q") || "").trim();
  const actorRole = sp.get("role") || "";
  const action = sp.get("action") || "";
  const sectionId = sp.get("section") || "";
  const paging = parsePaging(sp);
  const Model = type === "request" ? RequestLog : AuditLog;
  const filter = await buildFilter(type, q);
  const extra = [];
  if (actorRole && ROLE_LABELS[actorRole]) extra.push({ actorRole });
  if (action) extra.push({ action });
  const section = LOG_SECTIONS.find((item) => item.id === sectionId);
  if (section && type !== "request") {
    extra.push({ $or: [{ entity: { $in: section.entities } }, { action: { $in: section.actions } }] });
  }
  if (extra.length) {
    const base = Object.keys(filter).length ? [filter] : [];
    Object.keys(filter).forEach((key) => delete filter[key]);
    filter.$and = [...base, ...extra];
  }
  const [result, stats, visits] = await Promise.all([
    findPaged(Model, filter, { createdAt: -1 }, paging),
    actionStats(Model, filter),
    visitSummary(),
  ]);
  const list = await fillActorMobiles(result.list);
  const sessions = await mapLatestActiveSessions(list.map((l) => l.actorUserId));
  return json({
    ...result,
    list: list.map((l) => ({
      ...l,
      activeSession: l.actorUserId ? sessions[String(l.actorUserId)] || null : null,
    })),
    stats: { ...stats, ...visits },
  });
}
