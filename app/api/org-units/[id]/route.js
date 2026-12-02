import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fail, json, readJson, clientIp } from "@/lib/http";
import { addAudit } from "@/lib/logging";
import OrgUnit from "@/models/OrgUnit";
import { ROLES } from "@/lib/constants";
import { applyDistrictItClass, normalizeOrgUnit, orgUnitScope } from "@/lib/orgUnits";

async function loadScoped(user, role, id) {
  const scope = await orgUnitScope(user, role);
  if (!scope.ok) return { error: fail("دسترسی مجاز نیست", 403) };
  const item = await OrgUnit.findOne({ _id: id, ...scope.filter });
  if (!item) return { error: fail("یافت نشد", 404), scope };
  return { item, scope };
}

export async function PUT(req, { params }) {
  const { user, session, role, error } = await requireUser();
  if (error) return error;
  await connectDB();
  const { id } = await params;
  const loaded = await loadScoped(user, role, id);
  if (loaded.error) return loaded.error;
  const body = await readJson(req);
  const parsed = role === ROLES.district_it ? applyDistrictItClass(loaded.item, body) : normalizeOrgUnit(body);
  if (parsed.error) return fail(parsed.error);
  if (loaded.scope.districtCode && parsed.value.districtCode !== loaded.scope.districtCode) {
    return fail("فقط واحدهای سازمانی منطقه خودتان قابل ویرایش است");
  }
  loaded.item.set(parsed.value);
  await loaded.item.save();
  await addAudit(session, "org_unit_update", "OrgUnit", loaded.item._id, { schoolCode: loaded.item.schoolCode }, clientIp(req));
  return json({ item: loaded.item });
}

export async function DELETE(_req, { params }) {
  const { user, session, role, error } = await requireUser();
  if (error) return error;
  await connectDB();
  const { id } = await params;
  if (role === ROLES.district_it) return fail("حذف کلاس برای کارشناس فناوری منطقه مجاز نیست", 403);
  const loaded = await loadScoped(user, role, id);
  if (loaded.error) return loaded.error;
  await loaded.item.deleteOne();
  await addAudit(session, "org_unit_delete", "OrgUnit", id, {}, clientIp(_req));
  return json({ ok: true });
}
