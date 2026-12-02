import { requireUser } from "@/lib/auth";
import { fail, json, readJson, clientIp } from "@/lib/http";
import { addAudit } from "@/lib/logging";
import { applyDecisions, districtReport, loadCareContext, provinceReport } from "@/lib/careForms";
import { parseDayKey } from "@/lib/careRules";

export async function POST(req) {
  const { user, session, role, error } = await requireUser(["district_head", "director_general", "admin"]);
  if (error) return error;
  const body = await readJson(req);
  const result = await applyDecisions({
    user: { _id: user._id, activeRole: role, districtCode: user.districtCode || "" },
    dayKey: body.dayKey,
    items: body.items,
    closedDays: body.closedDays,
    action: body.action,
  });
  if (result.error) return fail(result.error);
  await addAudit(
    session,
    body.action === "confirm" ? "care_closure_confirm" : body.action === "request" ? "care_closure_request" : body.action === "cancel" ? "care_closure_cancel" : "care_closure_reject",
    "CareDecision",
    "",
    { dayKey: body.dayKey, count: (body.items || []).length },
    clientIp(req)
  );
  const { rules, year } = await loadCareContext(user);
  const dayKey = parseDayKey(body.dayKey)?.dayKey;
  if (role === "director_general" || (role === "admin" && body.view === "province")) {
    return json({ report: await provinceReport({ dayKey, rules, academicYear: year }) });
  }
  const districtCode = role === "district_head" ? user.districtCode : body.districtCode || user.districtCode;
  return json({ report: await districtReport({ districtCode: String(districtCode || ""), dayKey, rules, academicYear: year }) });
}
