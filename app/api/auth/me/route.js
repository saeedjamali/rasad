import { connectDB } from "@/lib/db";
import { json } from "@/lib/http";
import { getSession, publicUser } from "@/lib/auth";
import User from "@/models/User";
import { findRegion, findRegionByName, loadRegionMap, regionLabel } from "@/lib/regions";
import { getSettings } from "@/lib/settings";
import OrgUnit from "@/models/OrgUnit";

export async function GET() {
  await connectDB();
  const session = await getSession();
  if (!session?.userId) return json({ user: null });
  const user = await User.findById(session.userId);
  if (!user) return json({ user: null });
  const map = await loadRegionMap();
  const region = findRegion(map, user.districtCode) || findRegionByName(map, user.districtCode);
  const schoolCodes = [...new Set((user.schoolCodes || []).map((code) => String(code || "").trim()).filter(Boolean))];
  let schools = schoolCodes.map((schoolCode) => ({ schoolCode, schoolName: "", label: schoolCode }));
  if (schoolCodes.length) {
    const settings = await getSettings();
    const year = settings.activeAcademicYear || "";
    const rows = await OrgUnit.find(year ? { schoolCode: { $in: schoolCodes }, academicYear: year } : { schoolCode: { $in: schoolCodes } })
      .select("schoolCode schoolName")
      .lean();
    const names = new Map();
    for (const row of rows) {
      if (!names.has(row.schoolCode) && row.schoolName) names.set(row.schoolCode, row.schoolName);
    }
    if (year && names.size < schoolCodes.length) {
      const extra = await OrgUnit.find({ schoolCode: { $in: schoolCodes.filter((code) => !names.has(code)) } })
        .select("schoolCode schoolName")
        .lean();
      for (const row of extra) {
        if (!names.has(row.schoolCode) && row.schoolName) names.set(row.schoolCode, row.schoolName);
      }
    }
    schools = schoolCodes.map((schoolCode) => {
      const schoolName = names.get(schoolCode) || "";
      return { schoolCode, schoolName, label: schoolName ? `${schoolName} (${schoolCode})` : schoolCode };
    });
  }
  return json({
    user: {
      ...publicUser(user, session),
      districtName: region?.districtName || "",
      districtLabel: region ? regionLabel(region) : user.districtCode || "",
      hasPassword: Boolean(user.passwordHash),
      schoolCodes,
      schools,
    },
  });
}
