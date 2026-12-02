import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fail } from "@/lib/http";
import { jsonToBuffer, orgUnitsToRows } from "@/lib/excel";
import OrgUnit from "@/models/OrgUnit";
import { orgUnitScope } from "@/lib/orgUnits";

export async function GET() {
  const { user, role, error } = await requireUser();
  if (error) return error;
  await connectDB();
  const scope = await orgUnitScope(user, role);
  if (!scope.ok) return fail("دسترسی مجاز نیست", 403);
  const list = await OrgUnit.find(scope.filter).sort({ schoolCode: 1, academicYear: -1 }).lean();
  const buf = jsonToBuffer(orgUnitsToRows(list), "org-units");
  return new Response(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": "attachment; filename=org-units.xlsx",
    },
  });
}
