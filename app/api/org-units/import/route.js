import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fail, json, clientIp } from "@/lib/http";
import { addAudit } from "@/lib/logging";
import { mapOrgUnitRow, sheetToJson, workbookFromBuffer } from "@/lib/excel";
import OrgUnit from "@/models/OrgUnit";
import { ROLES } from "@/lib/constants";
import { normalizeOrgUnit, orgUnitMatchKey, orgUnitScope } from "@/lib/orgUnits";

export async function POST(req) {
  const { user, session, role, error } = await requireUser();
  if (error) return error;
  await connectDB();
  if (role === ROLES.district_it) return fail("بارگذاری گروهی برای کارشناس فناوری منطقه مجاز نیست", 403);
  const scope = await orgUnitScope(user, role);
  if (!scope.ok) return fail("دسترسی مجاز نیست", 403);
  const form = await req.formData();
  const file = form.get("file");
  if (!file || typeof file === "string") return fail("فایل اکسل ارسال نشده");
  const rows = sheetToJson(workbookFromBuffer(Buffer.from(await file.arrayBuffer())));
  let created = 0;
  let updated = 0;
  const errors = [];
  for (let i = 0; i < rows.length; i++) {
    const parsed = normalizeOrgUnit(mapOrgUnitRow(rows[i]));
    if (parsed.error) {
      errors.push(`ردیف ${i + 2}: ${parsed.error}`);
      continue;
    }
    if (scope.districtCode && parsed.value.districtCode !== scope.districtCode) {
      errors.push(`ردیف ${i + 2}: کد منطقه با منطقه شما یکی نیست`);
      continue;
    }
    try {
      const key = orgUnitMatchKey(parsed.value);
      const found = await OrgUnit.find({
        schoolCode: parsed.value.schoolCode,
        academicYear: parsed.value.academicYear,
        ...(scope.filter || {}),
      }).lean();
      const existing = found.find((row) => orgUnitMatchKey(row) === key);
      if (existing) {
        await OrgUnit.updateOne({ _id: existing._id }, { $set: parsed.value });
        updated += 1;
      } else {
        await OrgUnit.create(parsed.value);
        created += 1;
      }
    } catch (e) {
      errors.push(`ردیف ${i + 2}: ${e.message}`);
    }
  }
  await addAudit(session, "org_unit_import", "OrgUnit", "", { created, updated, errors: errors.length }, clientIp(req));
  return json({ created, updated, errors });
}
