import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fail, json, readJson, clientIp } from "@/lib/http";
import { addAudit } from "@/lib/logging";
import { normalizeMobile } from "@/lib/usersync";
import { ROLES, ROLE_LABELS } from "@/lib/constants";
import User from "@/models/User";
import { applyUserRegion, decorateUsers, loadRegionMap } from "@/lib/regions";
import { DISTRICT_IT_ASSIGNABLE_ROLES, districtUserFilter, districtUserScope, parseSchoolCodes, prepareDistrictUser } from "@/lib/orgUnits";
import OrgUnit from "@/models/OrgUnit";
import { findPaged, parsePaging } from "@/lib/pagination";

export async function GET(req) {
  const { user, role, error } = await requireUser();
  if (error) return error;
  await connectDB();
  const scope = await districtUserScope(user, role);
  if (!scope.ok) return fail("دسترسی مجاز نیست", 403);
  const sp = new URL(req.url).searchParams;
  if (scope.mode === "district" && sp.get("lookup") === "schools") {
    const rows = await OrgUnit.aggregate([
      { $match: { districtCode: scope.districtCode } },
      { $group: { _id: "$schoolCode", schoolName: { $first: "$schoolName" } } },
      { $sort: { _id: 1 } },
    ]);
    return json({
      schools: rows.map((row) => ({ schoolCode: row._id, schoolName: row.schoolName || "" })),
      districtCode: scope.districtCode,
    });
  }
  const q = (sp.get("q") || "").trim();
  const roleFilter = sp.get("role") || "";
  const paging = parsePaging(sp);
  const and = [];
  if (roleFilter && Object.values(ROLES).includes(roleFilter)) {
    and.push({ roles: roleFilter });
  }
  if (q) {
    const safe = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const map = await loadRegionMap();
    const codes = [];
    for (const r of map.values()) {
      if (String(r.districtName).includes(q) || String(r.districtCode).includes(q)) {
        codes.push(r.districtCode);
      }
    }
    const roleHits = Object.entries(ROLE_LABELS)
      .filter(([k, v]) => k.includes(q) || v.includes(q))
      .map(([k]) => k);
    and.push({
      $or: [
        { mobile: new RegExp(safe, "i") },
        { personnelCode: new RegExp(safe, "i") },
        { fullName: new RegExp(safe, "i") },
        { districtCode: new RegExp(safe, "i") },
        { schoolCodes: new RegExp(safe, "i") },
        ...(codes.length ? [{ districtCode: { $in: codes } }] : []),
        ...(roleHits.length ? [{ roles: { $in: roleHits } }] : []),
      ],
    });
  }
  if (scope.mode === "district") and.push(await districtUserFilter(scope.districtCode));
  const filter = and.length ? { $and: and } : {};
  const result = await findPaged(User, filter, { createdAt: -1 }, paging);
  const mapped = await decorateUsers(result.list.map((u) => ({ ...u, passwordHash: undefined })));
  return json({ ...result, list: mapped });
}

export async function PATCH(req) {
  const { user, session, role, error } = await requireUser();
  if (error) return error;
  await connectDB();
  const scope = await districtUserScope(user, role);
  if (!scope.ok) return fail("دسترسی مجاز نیست", 403);
  const body = await readJson(req);
  const targetRole = String(body.role || "");
  if (!Object.values(ROLES).includes(targetRole)) return fail("نقش را انتخاب کنید");
  if (scope.mode === "district" && !DISTRICT_IT_ASSIGNABLE_ROLES.includes(targetRole)) {
    return fail("قفل گروهی این نقش برای منطقه شما مجاز نیست");
  }
  const locked = Boolean(body.isLocked);
  const filter = scope.mode === "district"
    ? { $and: [await districtUserFilter(scope.districtCode), { roles: targetRole, _id: { $ne: user._id } }] }
    : { roles: targetRole, _id: { $ne: user._id } };
  const result = await User.updateMany(filter, { $set: { isLocked: locked } });
  await addAudit(
    session,
    "user_lock_role",
    "User",
    targetRole,
    { role: targetRole, isLocked: locked, matched: result.matchedCount, districtCode: scope.districtCode || "" },
    clientIp(req)
  );
  return json({ matched: result.matchedCount, modified: result.modifiedCount, isLocked: locked });
}

export async function POST(req) {
  const { user, session, role, error } = await requireUser();
  if (error) return error;
  await connectDB();
  const scope = await districtUserScope(user, role);
  if (!scope.ok) return fail("دسترسی مجاز نیست", 403);
  const body = await readJson(req);
  if (scope.mode === "district") {
    const prepared = await prepareDistrictUser(body, scope.districtCode);
    if (prepared.error) return fail(prepared.error);
    body.roles = prepared.roles;
    body.schoolCodes = prepared.schoolCodes;
    body.districtCode = prepared.districtCode;
  }
  await applyUserRegion(body);
  if (scope.mode === "district") body.districtCode = scope.districtCode;
  const mobile = normalizeMobile(body.mobile);
  if (!mobile || !body.personnelCode) return fail("شماره همراه و کد پرسنلی الزامی است");
  if (await User.findOne({ mobile })) return fail("شماره همراه تکراری است");
  if (await User.findOne({ personnelCode: body.personnelCode })) {
    return fail("کد پرسنلی تکراری است");
  }
  const doc = await User.create({
    mobile,
    personnelCode: body.personnelCode,
    fullName: body.fullName || "",
    roles: body.roles?.length ? body.roles : [ROLES.personnel],
    districtCode: body.districtCode || "",
    provinceCode: body.provinceCode || "17",
    schoolCodes: parseSchoolCodes(body.schoolCodes),
    isActive: body.isActive !== false,
    isLocked: !!body.isLocked,
    passwordHash: body.password ? await bcrypt.hash(body.password, 10) : "",
  });
  await addAudit(session, "user_create", "User", doc._id, { mobile }, clientIp(req));
  return json({ item: { ...doc.toObject(), passwordHash: undefined } });
}
