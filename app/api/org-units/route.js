import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fail, json, readJson, clientIp } from "@/lib/http";
import { addAudit } from "@/lib/logging";
import { findPaged, parsePaging } from "@/lib/pagination";
import OrgUnit from "@/models/OrgUnit";
import { ROLES } from "@/lib/constants";
import { applyDistrictItClass, digitsOnly, groupOrgUnitSchools, normalizeOrgUnit, orgUnitScope } from "@/lib/orgUnits";

export async function GET(req) {
  const { user, role, error } = await requireUser();
  if (error) return error;
  await connectDB();
  const scope = await orgUnitScope(user, role);
  if (!scope.ok) return fail("دسترسی مجاز نیست", 403);
  const sp = new URL(req.url).searchParams;
  const q = (sp.get("q") || "").trim();
  const level = (sp.get("level") || "").trim();
  const paging = parsePaging(sp);
  const filter = { ...scope.filter };
  if (level) filter.level = level;
  if (q) {
    const safe = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { schoolCode: new RegExp(safe, "i") },
      { schoolName: new RegExp(safe, "i") },
      { districtCode: new RegExp(safe, "i") },
      { districtName: new RegExp(safe, "i") },
      { academicYear: new RegExp(safe, "i") },
      { classTitle: new RegExp(safe, "i") },
      { major: new RegExp(safe, "i") },
    ];
  }
  if (sp.get("grouped") === "1") {
    const codes = await OrgUnit.aggregate([
      { $match: filter },
      { $group: { _id: "$schoolCode" } },
      { $sort: { _id: 1 } },
    ]);
    const total = codes.length;
    const pages = Math.max(1, Math.ceil(total / paging.limit) || 1);
    const page = Math.min(paging.page, pages);
    const slice = codes.slice((page - 1) * paging.limit, page * paging.limit).map((row) => row._id);
    const rows = slice.length
      ? await OrgUnit.find({ ...filter, schoolCode: { $in: slice } }).sort({ grade: 1, classTitle: 1 }).lean()
      : [];
    const order = new Map(slice.map((code, i) => [code, i]));
    const list = groupOrgUnitSchools(rows).sort(
      (a, b) => (order.get(a.schoolCode) ?? 0) - (order.get(b.schoolCode) ?? 0)
    );
    return json({ list, total, page, limit: paging.limit, pages });
  }
  const result = await findPaged(OrgUnit, filter, { schoolCode: 1, academicYear: -1 }, paging);
  return json(result);
}

export async function POST(req) {
  const { user, session, role, error } = await requireUser();
  if (error) return error;
  await connectDB();
  const scope = await orgUnitScope(user, role);
  if (!scope.ok) return fail("دسترسی مجاز نیست", 403);
  const body = await readJson(req);
  let parsed;
  if (role === ROLES.district_it) {
    const schoolCode = digitsOnly(body.schoolCode);
    const existing = await OrgUnit.findOne({ ...scope.filter, schoolCode }).lean();
    if (!existing) return fail("افزودن واحد سازمانی جدید مجاز نیست. فقط می‌توانید به واحد موجود کلاس اضافه کنید.");
    parsed = applyDistrictItClass(existing, body);
  } else {
    parsed = normalizeOrgUnit(body);
  }
  if (parsed.error) return fail(parsed.error);
  if (scope.districtCode && parsed.value.districtCode !== scope.districtCode) {
    return fail("فقط واحدهای سازمانی منطقه خودتان قابل ثبت است");
  }
  const item = await OrgUnit.create(parsed.value);
  await addAudit(session, "org_unit_create", "OrgUnit", item._id, { schoolCode: item.schoolCode }, clientIp(req));
  return json({ item });
}
