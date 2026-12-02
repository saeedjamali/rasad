import { requireUser } from "@/lib/auth";
import { fail, json, readJson, clientIp } from "@/lib/http";
import { addAudit } from "@/lib/logging";
import { editWindow, monthDayKeys, parseDayKey, tehranNow, weekDayKeys } from "@/lib/careRules";
import { getSettings } from "@/lib/settings";
import {
  applyDecisions,
  calendarMarks,
  careTrend,
  districtReport,
  formPayload,
  homeSummary,
  loadCareContext,
  managerSchools,
  managerUnitProfiles,
  provinceReport,
  saveCareForm,
} from "@/lib/careForms";

const ROLES = ["org_unit_manager", "district_head", "director_general", "admin"];

function actor(user, role) {
  return { _id: user._id, activeRole: role, schoolCodes: user.schoolCodes || [], districtCode: user.districtCode || "" };
}

export async function GET(req) {
  const { user, role, error } = await requireUser(ROLES);
  if (error) return error;
  const { rules, year } = await loadCareContext(user);
  const sp = new URL(req.url).searchParams;
  const scope = sp.get("scope") || "form";
  if (scope === "home") return json(await homeSummary(actor(user, role)));
  if (!year) return fail("سال تحصیلی فعال در تنظیمات مشخص نشده است.");
  const today = tehranNow();
  if (scope === "calendar") {
    if (role !== "org_unit_manager" && role !== "admin") return fail("دسترسی مجاز نیست", 403);
    const schoolCode = sp.get("schoolCode") || "";
    if (role !== "admin" && !managerSchools(user).includes(schoolCode)) return fail("واحد سازمانی نامعتبر است.", 403);
    const mode = sp.get("mode") === "month" ? "month" : "week";
    const month = parseDayKey(`${sp.get("month") || `${today.jy}-${String(today.jm).padStart(2, "0")}`}-01`);
    const dayKeys = mode === "month" && month ? monthDayKeys(month.jy, month.jm) : weekDayKeys(today);
    const marks = await calendarMarks({ schoolCode, academicYear: year, dayKeys, rules });
    const morning = editWindow({ dayKey: today.dayKey, shift: "morning", locked: false, rules, now: today });
    const afternoon = editWindow({ dayKey: today.dayKey, shift: "afternoon", locked: false, rules, now: today });
    const units = await managerUnitProfiles(role === "admin" ? [schoolCode] : managerSchools(user), year);
    return json({
      year,
      dayKeys,
      marks,
      today: today.dayKey,
      openDay: morning.ok || afternoon.ok ? today.dayKey : "",
      rules,
      units,
      mode,
    });
  }
  if (scope === "district") {
    if (role !== "district_head" && role !== "admin") return fail("دسترسی مجاز نیست", 403);
    const dayKey = parseDayKey(sp.get("day") || today.dayKey)?.dayKey;
    if (!dayKey) return fail("تاریخ نامعتبر است.");
    const districtCode = role === "admin" ? sp.get("district") || user.districtCode : user.districtCode;
    if (!districtCode) return fail("کد منطقه برای این کاربر ثبت نشده است.");
    return json({ year, rules, report: await districtReport({ districtCode: String(districtCode), dayKey, rules, academicYear: year }) });
  }
  if (scope === "trend") {
    if (role !== "director_general" && role !== "admin") return fail("دسترسی مجاز نیست", 403);
    return json(await careTrend({ academicYear: year, mode: sp.get("mode") || "week" }));
  }
  if (scope === "province-brief") {
    if (role !== "district_head") return fail("دسترسی مجاز نیست", 403);
    const parts = (await getSettings()).careHomeDistrict;
    if (!parts?.showProvince) return fail("خلاصه استان برای رئیس اداره منطقه غیرفعال است.", 403);
    const report = await provinceReport({ dayKey: today.dayKey, rules, academicYear: year });
    return json({
      parts,
      report: {
        dayKey: report.dayKey,
        warningClasses: report.warningClasses,
        confirmedClasses: report.confirmedClasses,
        warningSchools: report.warningSchools,
        confirmedSchools: report.confirmedSchools,
        warningDistricts: report.warningDistricts,
        confirmedDistricts: report.confirmedDistricts,
        care: report.care,
        total: report.total,
      },
    });
  }
  if (scope === "province") {
    if (role !== "director_general" && role !== "admin") return fail("دسترسی مجاز نیست", 403);
    const dayKey = parseDayKey(sp.get("day") || today.dayKey)?.dayKey;
    if (!dayKey) return fail("تاریخ نامعتبر است.");
    return json({ year, rules, report: await provinceReport({ dayKey, rules, academicYear: year }) });
  }
  if (role !== "org_unit_manager" && role !== "admin") return fail("دسترسی مجاز نیست", 403);
  const schoolCode = sp.get("schoolCode") || "";
  const dayKey = parseDayKey(sp.get("day") || today.dayKey)?.dayKey;
  const shift = sp.get("shift") || "";
  if (!schoolCode || !dayKey) return fail("واحد سازمانی و تاریخ لازم است.");
  if (role !== "admin" && !managerSchools(user).includes(schoolCode)) return fail("واحد سازمانی نامعتبر است.", 403);
  if (!["morning", "afternoon"].includes(shift)) return json({ year, needShift: true, dayKey, schoolCode });
  const payload = await formPayload({ schoolCode, academicYear: year, dayKey, shift, rules });
  if (payload.error) return fail(payload.error);
  return json({ year, rules, ...payload });
}

export async function POST(req) {
  const { user, session, role, error } = await requireUser(["org_unit_manager", "admin"]);
  if (error) return error;
  const body = await readJson(req);
  const result = await saveCareForm({
    user: actor(user, role),
    schoolCode: body.schoolCode,
    dayKey: body.dayKey,
    shift: body.shift,
    rows: body.rows,
  });
  if (result.error) return fail(result.error);
  await addAudit(session, "care_form_save", "CareForm", "", { schoolCode: body.schoolCode, dayKey: body.dayKey, shift: body.shift }, clientIp(req));
  return json(result);
}
