import { connectDB } from "@/lib/db";
import OrgUnit from "@/models/OrgUnit";
import CareForm from "@/models/CareForm";
import CareDecision from "@/models/CareDecision";
import User from "@/models/User";
import Personnel from "@/models/Personnel";
import { ROLES } from "@/lib/constants";
import { getSettings } from "@/lib/settings";
import {
  careRowKey,
  closedShiftsForDay,
  evaluateClass,
  evaluateDistrict,
  evaluateSchool,
  editWindow,
  monthLabel,
  parseDayKey,
  closureDayTokens,
  shiftDayKey,
  tehranNow,
  weekdayIndex,
  weekDayKeys,
} from "@/lib/careRules";

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

async function classRows(schoolCode, academicYear) {
  const docs = await OrgUnit.find({ schoolCode: String(schoolCode), academicYear }).lean();
  const map = new Map();
  for (const doc of docs) {
    const row = {
      grade: doc.grade || "",
      classTitle: doc.classTitle || "",
      major: doc.major || "",
      level: doc.level || "",
      girlCount: num(doc.girlCount),
      boyCount: num(doc.boyCount),
    };
    const key = careRowKey(row);
    const prev = map.get(key);
    if (!prev) map.set(key, row);
    else {
      prev.girlCount += row.girlCount;
      prev.boyCount += row.boyCount;
    }
  }
  return [...map.values()];
}

function decorateRows(rows, rules, decisions) {
  return rows.map((row) => {
    const stats = evaluateClass(row, rules);
    const decision = decisions.find(
      (item) => item.scope === "class" && item.grade === row.grade && item.classTitle === row.classTitle && item.major === (row.major || "")
    );
    return { ...row, ...stats, decision: decision || null };
  });
}

export async function loadCareContext(user) {
  await connectDB();
  const settings = await getSettings();
  return { settings, rules: settings.careForm, year: settings.activeAcademicYear || "" };
}

export async function schoolProfile(schoolCode, academicYear) {
  const doc = await OrgUnit.findOne({ schoolCode: String(schoolCode), academicYear }).lean();
  if (!doc) return null;
  return {
    schoolCode: doc.schoolCode,
    schoolName: doc.schoolName || "",
    districtCode: doc.districtCode || "",
    districtName: doc.districtName || "",
  };
}

export function managerSchools(user) {
  return [...new Set((user?.schoolCodes || []).map((code) => String(code || "").trim()).filter(Boolean))];
}

export async function managerUnitProfiles(codes, academicYear) {
  const list = [...new Set((codes || []).map((code) => String(code || "").trim()).filter(Boolean))];
  const docs = await OrgUnit.find({ schoolCode: { $in: list }, academicYear }).select("schoolCode schoolName").lean();
  const names = new Map();
  for (const doc of docs) {
    if (!names.has(doc.schoolCode) && doc.schoolName) names.set(doc.schoolCode, doc.schoolName);
  }
  return list.map((schoolCode) => ({ schoolCode, schoolName: names.get(schoolCode) || "" }));
}

export async function calendarMarks({ schoolCode, academicYear, dayKeys, rules }) {
  const forms = await CareForm.find({ schoolCode, academicYear, dayKey: { $in: dayKeys } }).lean();
  const decisions = await CareDecision.find({ schoolCode, dayKey: { $in: dayKeys }, action: "confirm" }).lean();
  const tokens = dayKeys.flatMap((key) => [`${key}|morning`, `${key}|afternoon`]);
  const unit = await OrgUnit.findOne({ schoolCode: String(schoolCode), academicYear }).select("districtCode").lean();
  const districtCode = unit?.districtCode || "";
  const closures = tokens.length
    ? await CareDecision.find({
        action: "confirm",
        closedDays: { $in: tokens },
        $or: [
          { schoolCode, scope: { $in: ["class", "school"] } },
          ...(districtCode ? [{ scope: "district", districtCode }] : []),
        ],
      }).select("closedDays scope").lean()
    : [];
  const byDay = {};
  for (const key of dayKeys) {
    byDay[key] = {
      saved: false,
      warning: false,
      confirmed: false,
      holidayShifts: closedShiftsForDay(key, rules),
      confirmedShifts: [],
      schoolClosedShifts: [],
      classClosedShifts: [],
    };
  }
  for (const form of forms) {
    const bucket = byDay[form.dayKey];
    if (!bucket) continue;
    bucket.saved = true;
    if ((form.rows || []).some((row) => evaluateClass(row, rules).warning)) bucket.warning = true;
  }
  for (const item of decisions) {
    if (byDay[item.dayKey]) byDay[item.dayKey].confirmed = true;
  }
  for (const item of closures) {
    for (const token of item.closedDays || []) {
      const [day, shift] = String(token).split("|");
      if (!byDay[day] || (shift !== "morning" && shift !== "afternoon")) continue;
      if (!byDay[day].confirmedShifts.includes(shift)) byDay[day].confirmedShifts.push(shift);
      const list = item.scope === "class" ? byDay[day].classClosedShifts : byDay[day].schoolClosedShifts;
      if (!list.includes(shift)) list.push(shift);
    }
  }
  return byDay;
}

export async function formPayload({ schoolCode, academicYear, dayKey, shift, rules }) {
  const profile = await schoolProfile(schoolCode, academicYear);
  if (!profile) return { error: "برای این واحد سازمانی در سال تحصیلی فعال کلاسی ثبت نشده است." };
  const template = await classRows(schoolCode, academicYear);
  const saved = await CareForm.findOne({ schoolCode, academicYear, dayKey, shift }).lean();
  const savedMap = new Map((saved?.rows || []).map((row) => [careRowKey(row), num(row.careCount)]));
  const decisions = await CareDecision.find({ schoolCode, dayKey, shift, scope: { $in: ["class", "school"] } }).lean();
  const districtDecision = await CareDecision.findOne({
    scope: "district",
    dayKey,
    districtCode: profile.districtCode,
    action: "confirm",
  }).lean();
  const locked = Boolean(saved?.locked) || decisions.some((item) => item.action === "confirm") || Boolean(districtDecision);
  const covering = await CareDecision.find({
    action: "confirm",
    closedDays: `${dayKey}|${shift}`,
    $or: [
      { schoolCode, scope: { $in: ["class", "school"] } },
      ...(profile.districtCode ? [{ scope: "district", districtCode: profile.districtCode }] : []),
    ],
  }).select("scope grade classTitle major action closedDays").lean();
  const schoolWide = covering.some((item) => item.scope === "school" || item.scope === "district");
  const closedClassKeys = new Set(covering.filter((item) => item.scope === "class").map((item) => careRowKey(item)));
  const rows = decorateRows(
    template.map((row) => ({ ...row, careCount: savedMap.get(careRowKey(row)) || 0 })),
    rules,
    decisions
  ).map((row) => {
    const spanClosed = schoolWide || closedClassKeys.has(careRowKey(row));
    const carried = covering.find((item) => item.scope === "class" && careRowKey(item) === careRowKey(row));
    return { ...row, spanClosed, decision: row.decision || (spanClosed ? carried || null : null) };
  });
  const school = evaluateSchool(rows, rules);
  const schoolDecision = decisions.find((item) => item.scope === "school") || null;
  let window = editWindow({ dayKey, shift, locked, rules });
  if (schoolWide) window = { ok: false, reason: "این نوبت در بازه تعطیلی تاییدشده است و نیازی به ثبت فرم نیست." };
  else if (rows.length && rows.every((row) => row.spanClosed)) window = { ok: false, reason: "همه کلاس‌های این نوبت در بازه تعطیلی تاییدشده هستند و نیازی به ثبت فرم نیست." };
  return {
    profile,
    academicYear,
    dayKey,
    shift,
    rows,
    school: { ...school, decision: schoolDecision },
    districtDecision: districtDecision || null,
    locked,
    editable: window.ok,
    lockReason: window.reason,
    saved: Boolean(saved),
    rules,
  };
}

export async function saveCareForm({ user, schoolCode, dayKey, shift, rows }) {
  const { rules, year } = await loadCareContext(user);
  if (!year) return { error: "سال تحصیلی فعال در تنظیمات مشخص نشده است." };
  if (!parseDayKey(dayKey)) return { error: "تاریخ نامعتبر است." };
  if (!["morning", "afternoon"].includes(shift)) return { error: "نوبت تحصیلی را انتخاب کنید." };
  if (!managerSchools(user).includes(String(schoolCode)) && user.activeRole !== "admin") {
    return { error: "این واحد سازمانی برای شما ثبت نشده است." };
  }
  const current = await formPayload({ schoolCode, academicYear: year, dayKey, shift, rules });
  if (current.error) return current;
  if (!current.editable && user.activeRole !== "admin") return { error: current.lockReason || "ویرایش این فرم ممکن نیست." };
  const allowed = new Map(current.rows.map((row) => [careRowKey(row), row]));
  const nextRows = [];
  for (const row of rows || []) {
    const base = allowed.get(careRowKey(row));
    if (!base) continue;
    const total = num(base.girlCount) + num(base.boyCount);
    const careCount = base.spanClosed ? num(base.careCount) : Math.min(num(row.careCount), total);
    nextRows.push({
      grade: base.grade,
      classTitle: base.classTitle,
      major: base.major,
      level: base.level,
      girlCount: base.girlCount,
      boyCount: base.boyCount,
      careCount,
    });
  }
  await CareForm.findOneAndUpdate(
    { schoolCode, academicYear: year, dayKey, shift },
    {
      $set: {
        schoolName: current.profile.schoolName,
        districtCode: current.profile.districtCode,
        districtName: current.profile.districtName,
        rows: nextRows,
        updatedBy: user._id,
      },
    },
    { upsert: true, new: true }
  );
  return formPayload({ schoolCode, academicYear: year, dayKey, shift, rules });
}

function schoolBundle(forms, rules, decisions) {
  const bySchool = new Map();
  for (const form of forms) {
    const current = bySchool.get(form.schoolCode) || {
      schoolCode: form.schoolCode,
      schoolName: form.schoolName,
      districtCode: form.districtCode,
      districtName: form.districtName,
      shifts: [],
    };
    const shiftDecisions = decisions.filter((item) => item.schoolCode === form.schoolCode && item.shift === form.shift);
    const rows = decorateRows(form.rows || [], rules, shiftDecisions);
    const school = evaluateSchool(rows, rules);
    current.shifts.push({
      shift: form.shift,
      locked: Boolean(form.locked),
      rows,
      school: { ...school, decision: shiftDecisions.find((item) => item.scope === "school") || null },
      warningClasses: rows.filter((row) => row.warning && row.decision?.action !== "confirm").length,
      confirmedClasses: rows.filter((row) => row.decision?.action === "confirm").length,
    });
    bySchool.set(form.schoolCode, current);
  }
  return [...bySchool.values()].map((school) => {
    const totalStudents = school.shifts.reduce((sum, item) => sum + Number(item.school.studentTotal ?? item.school.total ?? 0), 0);
    const careStudents = school.shifts.reduce((sum, item) => sum + Number(item.school.studentCare ?? item.school.care ?? 0), 0);
    const rollup = evaluateSchool(
      school.shifts.flatMap((item) => item.rows),
      rules
    );
    const lead = school.shifts.slice().sort((a, b) => Number(b.school.percent) - Number(a.school.percent))[0]?.school;
    const classBasis = (rules.schoolBasis || "students") === "classes";
    const pendingShifts = school.shifts.filter((item) => item.school.warning && item.school.decision?.action !== "confirm");
    const confirmedShifts = school.shifts.filter((item) => item.school.decision?.action === "confirm");
    const fullyConfirmed = confirmedShifts.length > 0 && pendingShifts.length === 0;
    return {
      ...school,
      total: classBasis && lead ? lead.total : totalStudents,
      care: classBasis && lead ? lead.care : careStudents,
      studentTotal: totalStudents,
      studentCare: careStudents,
      percent: classBasis && lead ? lead.percent : rollup.percent,
      basis: rules.schoolBasis || "students",
      warning: pendingShifts.length > 0,
      alert: school.shifts.some((item) => item.school.alert) && !fullyConfirmed,
      warningClasses: school.shifts.reduce((sum, item) => sum + item.warningClasses, 0),
      confirmedClasses: school.shifts.reduce((sum, item) => sum + item.confirmedClasses, 0),
      confirmedSchool: fullyConfirmed,
      decision: fullyConfirmed ? confirmedShifts[0].school.decision : null,
    };
  });
}

function coveredShifts(decision, dayKey) {
  const shifts = [];
  for (const token of decision?.closedDays || []) {
    const [day, shift] = String(token).split("|");
    if (day !== dayKey) continue;
    if ((shift === "morning" || shift === "afternoon") && !shifts.includes(shift)) shifts.push(shift);
  }
  return shifts;
}

function applySpanClosures(schools, spanDecisions, dayKey) {
  const districtDecisions = spanDecisions.filter((item) => item.scope === "district" && coveredShifts(item, dayKey).length);
  const districtShifts = [...new Set(districtDecisions.flatMap((item) => coveredShifts(item, dayKey)))];
  for (const school of schools) {
    const own = spanDecisions.filter((item) => item.schoolCode === school.schoolCode);
    const schoolDecision = own.find((item) => item.scope === "school" && coveredShifts(item, dayKey).length) || districtDecisions[0] || null;
    const schoolShifts = [...new Set([
      ...districtShifts,
      ...own.filter((item) => item.scope === "school").flatMap((item) => coveredShifts(item, dayKey)),
    ])];
    if (schoolShifts.length) {
      if (!school.shifts.length) {
        school.shifts = schoolShifts.map((shift) => ({
          shift,
          locked: true,
          rows: [],
          school: { warning: false, alert: false, decision: schoolDecision, total: 0, care: 0, percent: 0 },
          warningClasses: 0,
          confirmedClasses: 0,
          spanClosed: true,
        }));
      } else {
        for (const item of school.shifts) {
          if (!schoolShifts.includes(item.shift)) continue;
          item.spanClosed = true;
          item.school = { ...item.school, warning: false, alert: false, decision: item.school.decision?.action === "confirm" ? item.school.decision : schoolDecision };
          item.warningClasses = 0;
        }
      }
      school.decision = school.decision?.action === "confirm" ? school.decision : schoolDecision;
      school.spanClosed = true;
    }
    for (const item of school.shifts || []) {
      for (const row of item.rows || []) {
        const hit = own.find((decision) => (
          decision.scope === "class"
          && coveredShifts(decision, dayKey).includes(item.shift)
          && decision.grade === row.grade
          && decision.classTitle === row.classTitle
          && (decision.major || "") === (row.major || "")
        ));
        if (!hit || row.decision?.action === "confirm") continue;
        row.decision = hit;
        row.spanClosed = true;
        item.confirmedClasses += 1;
        if (row.warning) item.warningClasses = Math.max(0, item.warningClasses - 1);
      }
    }
    const pending = (school.shifts || []).filter((item) => item.school?.warning && item.school.decision?.action !== "confirm" && !item.spanClosed);
    if (school.spanClosed) {
      school.warning = pending.length > 0;
      school.alert = false;
      school.confirmedSchool = pending.length === 0;
    }
    school.warningClasses = (school.shifts || []).reduce((sum, item) => sum + item.warningClasses, 0);
    school.confirmedClasses = (school.shifts || []).reduce((sum, item) => sum + item.confirmedClasses, 0);
  }
  return districtDecisions[0] || null;
}

export async function districtReport({ districtCode, dayKey, rules, academicYear }) {
  const forms = academicYear
    ? await CareForm.find({ districtCode, dayKey, academicYear }).lean()
    : await CareForm.find({ districtCode, dayKey }).lean();
  const decisions = await CareDecision.find({ districtCode, dayKey }).lean();
  await backfillSchoolClassConfirms(forms, decisions, rules);
  const schools = schoolBundle(forms, rules, decisions);
  const units = academicYear
    ? await OrgUnit.find({ districtCode, academicYear }).select("schoolCode schoolName districtCode districtName girlCount boyCount studentCount").lean()
    : [];
  if (academicYear) {
    const known = new Set(schools.map((school) => school.schoolCode));
    for (const unit of units) {
      if (known.has(unit.schoolCode)) continue;
      known.add(unit.schoolCode);
      schools.push({
        schoolCode: unit.schoolCode,
        schoolName: unit.schoolName || "",
        districtCode: unit.districtCode || districtCode,
        districtName: unit.districtName || "",
        shifts: [],
        total: 0,
        care: 0,
        percent: 0,
        warning: false,
        alert: false,
        warningClasses: 0,
        confirmedClasses: 0,
        confirmedSchool: false,
      });
    }
  }
  const enrolledBySchool = enrollmentBySchool(units);
  for (const school of schools) school.enrolled = enrolledBySchool.get(school.schoolCode) || 0;
  await attachSchoolManagers(schools);
  const spanDecisions = await CareDecision.find({
    districtCode,
    action: "confirm",
    dayKey: { $ne: dayKey },
    closedDays: { $in: [`${dayKey}|morning`, `${dayKey}|afternoon`] },
  }).lean();
  const districtSpan = applySpanClosures(schools, spanDecisions, dayKey);
  const district = evaluateDistrict(schools, rules);
  const districtDecision = decisions.find((item) => item.scope === "district") || districtSpan || null;
  if (districtSpan) {
    district.warning = false;
    district.alert = false;
  }
  return {
    dayKey,
    districtCode,
    schools,
    district: { ...district, decision: districtDecision },
    warningClasses: schools.reduce((sum, school) => sum + school.warningClasses, 0),
    confirmedClasses: schools.reduce((sum, school) => sum + school.confirmedClasses, 0),
    warningSchools: schools.filter((school) => school.warning).length,
    confirmedSchools: schools.filter((school) => school.confirmedSchool).length,
  };
}

function addJalaliMonths(jy, jm, delta) {
  const index = jy * 12 + (jm - 1) + delta;
  const year = Math.floor(index / 12);
  return { jy: year, jm: index - year * 12 + 1 };
}

function trendBuckets(mode) {
  const now = tehranNow();
  if (mode === "month") {
    return Array.from({ length: 6 }, (_, i) => addJalaliMonths(now.jy, now.jm, i - 5)).map((part) => ({
      key: `${part.jy}-${String(part.jm).padStart(2, "0")}`,
      label: monthLabel(part.jy, part.jm),
      match: (dayKey) => String(dayKey || "").startsWith(`${part.jy}-${String(part.jm).padStart(2, "0")}`),
    }));
  }
  const currentStart = shiftDayKey(now.dayKey, -weekdayIndex(now.dayKey));
  return Array.from({ length: 8 }, (_, i) => {
    const start = shiftDayKey(currentStart, (i - 7) * 7);
    const days = new Set(Array.from({ length: 7 }, (_, d) => shiftDayKey(start, d)));
    const parsed = parseDayKey(start);
    return {
      key: start,
      label: parsed ? `${parsed.jd} ${monthLabel(parsed.jy, parsed.jm).split(" ")[0]}` : start,
      match: (dayKey) => days.has(dayKey),
    };
  });
}

export async function careTrend({ academicYear, mode }) {
  const buckets = trendBuckets(mode === "month" ? "month" : "week");
  const forms = await CareForm.find(academicYear ? { academicYear } : {}).select("districtCode districtName dayKey rows.careCount").lean();
  const names = new Map();
  const totals = new Map();
  for (const form of forms) {
    const code = String(form.districtCode || "");
    if (!code || !buckets.some((bucket) => bucket.match(form.dayKey))) continue;
    const care = (form.rows || []).reduce((sum, row) => sum + Number(row.careCount || 0), 0);
    if (!names.has(code) || form.districtName) names.set(code, form.districtName || names.get(code) || "");
    const bucket = buckets.find((item) => item.match(form.dayKey));
    const key = `${bucket.key}|${code}`;
    totals.set(key, (totals.get(key) || 0) + care);
    totals.set(`${bucket.key}|province`, (totals.get(`${bucket.key}|province`) || 0) + care);
  }
  const districts = [...names.keys()].sort((a, b) => a.localeCompare(b, "fa", { numeric: true }));
  const series = [
    { id: "province", name: "استان", values: buckets.map((bucket) => totals.get(`${bucket.key}|province`) || 0) },
    ...districts.map((code) => ({
      id: code,
      name: names.get(code) ? `${names.get(code)} (${code})` : `منطقه ${code}`,
      values: buckets.map((bucket) => totals.get(`${bucket.key}|${code}`) || 0),
    })),
  ];
  return { mode: mode === "month" ? "month" : "week", labels: buckets.map((bucket) => bucket.label), series };
}

export async function provinceReport({ dayKey, rules, academicYear }) {
  const forms = academicYear ? await CareForm.find({ dayKey, academicYear }).lean() : await CareForm.find({ dayKey }).lean();
  const unitCodes = academicYear
    ? await OrgUnit.distinct("districtCode", { academicYear, districtCode: { $ne: "" } })
    : [];
  const codes = [...new Set([...forms.map((form) => form.districtCode), ...unitCodes].filter(Boolean))];
  const districts = [];
  for (const code of codes) districts.push(await districtReport({ districtCode: code, dayKey, rules, academicYear }));
  return {
    dayKey,
    districts,
    warningClasses: districts.reduce((sum, item) => sum + item.warningClasses, 0),
    confirmedClasses: districts.reduce((sum, item) => sum + item.confirmedClasses, 0),
    warningSchools: districts.reduce((sum, item) => sum + item.warningSchools, 0),
    confirmedSchools: districts.reduce((sum, item) => sum + item.confirmedSchools, 0),
    warningDistricts: districts.filter((item) => item.district.warning).length,
    confirmedDistricts: districts.filter((item) => item.district.decision?.action === "confirm").length,
    care: districts.reduce((sum, item) => sum + Number(item.district.care || 0), 0),
    total: districts.reduce((sum, item) => sum + Number(item.district.total || 0), 0),
  };
}

async function attachSchoolManagers(schools) {
  const codes = [...new Set((schools || []).map((school) => String(school.schoolCode || "")).filter(Boolean))];
  const users = codes.length
    ? await User.find({ roles: ROLES.org_unit_manager, schoolCodes: { $in: codes } }).select("fullName mobile personnelCode schoolCodes").lean()
    : [];
  const personnelCodes = [...new Set(users.map((user) => user.personnelCode).filter(Boolean))];
  const people = personnelCodes.length
    ? await Personnel.find({ personnelCode: { $in: personnelCodes } }).select("personnelCode firstName lastName").lean()
    : [];
  const byPersonnel = new Map(people.map((person) => [person.personnelCode, person]));
  const bySchool = new Map();
  for (const user of users) {
    const person = byPersonnel.get(user.personnelCode);
    const firstName = person?.firstName || "";
    const lastName = person?.lastName || "";
    const manager = {
      firstName,
      lastName,
      fullName: [firstName, lastName].filter(Boolean).join(" ") || String(user.fullName || "").trim(),
      mobile: user.mobile || "",
    };
    for (const code of user.schoolCodes || []) {
      if (!codes.includes(String(code))) continue;
      if (!bySchool.has(String(code))) bySchool.set(String(code), []);
      bySchool.get(String(code)).push(manager);
    }
  }
  for (const school of schools || []) school.managers = bySchool.get(String(school.schoolCode || "")) || [];
}

function enrollmentBySchool(units) {
  const bySchool = new Map();
  for (const doc of units || []) {
    const count = num(doc.girlCount) + num(doc.boyCount) || num(doc.studentCount);
    bySchool.set(doc.schoolCode, (bySchool.get(doc.schoolCode) || 0) + count);
  }
  return bySchool;
}

async function lockForms(filter) {
  await CareForm.updateMany(filter, { $set: { locked: true } });
}

async function unlockIfClear(doc) {
  const still = await CareDecision.exists({
    schoolCode: doc.schoolCode,
    dayKey: doc.dayKey,
    shift: doc.shift,
    action: "confirm",
    scope: { $in: ["class", "school"] },
  });
  const district = await CareDecision.exists({ scope: "district", districtCode: doc.districtCode, dayKey: doc.dayKey, action: "confirm" });
  if (!still && !district) await CareForm.updateMany({ schoolCode: doc.schoolCode, dayKey: doc.dayKey, shift: doc.shift }, { $set: { locked: false } });
}

export async function applyDecisions({ user, dayKey, items, closedDays, action }) {
  if (!parseDayKey(dayKey)) return { error: "تاریخ نامعتبر است." };
  if (!["confirm", "reject", "request", "cancel"].includes(action)) return { error: "عملیات نامعتبر است." };
  const requested = closureSlots(closedDays);
  const allowedShifts = new Set(requested.map((token) => String(token).split("|")[1]).filter((shift) => shift === "morning" || shift === "afternoon"));
  const days = action === "reject" || action === "cancel" ? [] : requested;
  if (action !== "reject" && action !== "cancel" && !days.length) return { error: "روز و نوبت تعطیلی را در تقویم مشخص کنید." };
  const role = user.activeRole;
  const isHead = role === "district_head" || role === "admin";
  const isProvince = role === "director_general" || role === "admin";
  if (!isHead && !isProvince) return { error: "دسترسی تایید ندارید." };
  const { rules } = await loadCareContext(user);
  let touched = 0;
  for (const raw of items || []) {
    const scope = raw.scope;
    if (!["class", "school", "district"].includes(scope)) continue;
    if ((scope === "class" || scope === "school") && !isHead) continue;
    if (scope === "district" && action === "request" && role !== "district_head" && role !== "admin") continue;
    if (scope === "district" && action === "cancel" && !isProvince) continue;
    if (scope === "district" && action !== "request" && action !== "cancel" && !isProvince) continue;
    const districtCode = role === "district_head" ? String(user.districtCode || "") : String(raw.districtCode || user.districtCode || "");
    if (!districtCode) continue;
    if (role === "district_head" && String(raw.districtCode || districtCode) !== districtCode) continue;
    const doc = {
      scope,
      dayKey,
      shift: scope === "district" ? "" : String(raw.shift || ""),
      districtCode,
      schoolCode: scope === "district" ? "" : String(raw.schoolCode || ""),
      grade: scope === "class" ? String(raw.grade || "") : "",
      classTitle: scope === "class" ? String(raw.classTitle || "") : "",
      major: scope === "class" ? String(raw.major || "") : "",
      action,
      closedDays: action === "confirm" ? [...new Set([...days, ...closureDayTokens(dayKey, closureDaysForScope(scope, rules))])] : days,
      actorId: user._id,
      actorRole: role,
    };
    if ((scope === "class" || scope === "school") && !doc.schoolCode) continue;
    if ((scope === "class" || scope === "school") && !doc.shift) continue;
    if ((scope === "class" || scope === "school") && (action === "confirm" || action === "cancel") && !allowedShifts.has(doc.shift)) continue;
    if (action === "cancel") {
      const existing = await CareDecision.findOne({ ...decisionFilter(doc), action: "confirm" });
      if (!existing) continue;
      await CareDecision.deleteOne({ _id: existing._id });
      if (scope === "school") {
        await CareDecision.deleteMany({
          scope: "class",
          dayKey: doc.dayKey,
          shift: doc.shift,
          schoolCode: doc.schoolCode,
          action: "confirm",
        });
      }
      if (scope === "district") {
        const forms = await CareForm.find({ districtCode, dayKey }).select("schoolCode shift").lean();
        for (const form of forms) {
          await unlockIfClear({ schoolCode: form.schoolCode, dayKey, shift: form.shift, districtCode });
        }
      } else await unlockIfClear(doc);
      touched += 1;
      continue;
    }
    let form = null;
    if (scope === "class" || scope === "school") {
      form = await CareForm.findOne({ schoolCode: doc.schoolCode, dayKey, shift: doc.shift }).lean();
      if (!form) continue;
      if (scope === "class") {
        const row = (form.rows || []).find((item) => item.grade === doc.grade && item.classTitle === doc.classTitle && (item.major || "") === doc.major);
        if (!row || (action === "confirm" && !evaluateClass(row, rules).warning)) continue;
      } else if (action === "confirm" && !evaluateSchool(form.rows || [], rules).warning) continue;
    }
    if (scope === "district" && (action === "confirm" || action === "request")) {
      const report = await districtReport({ districtCode, dayKey, rules, academicYear: (await getSettings()).activeAcademicYear });
      if (!report.district.warning) continue;
    }
    await CareDecision.findOneAndUpdate({ ...decisionFilter(doc) }, { $set: doc }, { upsert: true });
    if (action === "confirm" && scope === "school" && form) await confirmEligibleClasses(form, doc, rules);
    if (action === "confirm") {
      if (scope === "district") await lockForms({ districtCode, dayKey });
      else await lockForms({ schoolCode: doc.schoolCode, dayKey, shift: doc.shift });
    } else if (scope !== "district") await unlockIfClear(doc);
    touched += 1;
  }
  if (!touched) return { error: action === "cancel" ? "تایید فعالی برای لغو انتخاب نشده است." : "مورد مشمول تعطیلی برای این عملیات انتخاب نشده است." };
  return { ok: true };
}

async function confirmEligibleClasses(form, schoolDoc, rules) {
  for (const row of form.rows || []) {
    if (!evaluateClass(row, rules).warning) continue;
    const classDoc = {
      ...schoolDoc,
      scope: "class",
      grade: String(row.grade || ""),
      classTitle: String(row.classTitle || ""),
      major: String(row.major || ""),
    };
    await CareDecision.findOneAndUpdate({ ...decisionFilter(classDoc) }, { $set: classDoc }, { upsert: true });
  }
}

async function backfillSchoolClassConfirms(forms, decisions, rules) {
  for (const form of forms) {
    const schoolDecision = decisions.find(
      (item) => item.scope === "school" && item.action === "confirm" && item.schoolCode === form.schoolCode && item.shift === form.shift
    );
    if (!schoolDecision) continue;
    for (const row of form.rows || []) {
      if (!evaluateClass(row, rules).warning) continue;
      const grade = String(row.grade || "");
      const classTitle = String(row.classTitle || "");
      const major = String(row.major || "");
      const exists = decisions.some(
        (item) => item.scope === "class" && item.action === "confirm" && item.schoolCode === form.schoolCode && item.shift === form.shift && item.grade === grade && item.classTitle === classTitle && item.major === major
      );
      if (exists) continue;
      const classDoc = {
        scope: "class",
        dayKey: schoolDecision.dayKey,
        shift: form.shift,
        districtCode: schoolDecision.districtCode,
        schoolCode: form.schoolCode,
        grade,
        classTitle,
        major,
        action: "confirm",
        closedDays: schoolDecision.closedDays || [],
        actorId: schoolDecision.actorId,
        actorRole: schoolDecision.actorRole,
      };
      await CareDecision.findOneAndUpdate({ ...decisionFilter(classDoc) }, { $set: classDoc }, { upsert: true });
      decisions.push(classDoc);
    }
  }
}

function closureDaysForScope(scope, rules) {
  if (scope === "class") return rules.classClosureDays;
  if (scope === "school") return rules.schoolClosureDays;
  if (scope === "district") return rules.districtClosureDays;
  return 0;
}

function closureSlots(values) {
  const out = [];
  for (const value of values || []) {
    const src = value && typeof value === "object" ? value : { dayKey: String(value).split("|")[0], shift: String(value).split("|")[1] };
    const day = parseDayKey(src.dayKey);
    const shifts = src.shift === "both" ? ["morning", "afternoon"] : [src.shift];
    for (const shift of shifts) {
      if (!day || (shift !== "morning" && shift !== "afternoon")) continue;
      const token = `${day.dayKey}|${shift}`;
      if (!out.includes(token)) out.push(token);
    }
  }
  return out;
}

function decisionFilter(doc) {
  return {
    scope: doc.scope,
    dayKey: doc.dayKey,
    shift: doc.shift,
    districtCode: doc.districtCode,
    schoolCode: doc.schoolCode,
    grade: doc.grade,
    classTitle: doc.classTitle,
    major: doc.major,
  };
}

export async function homeSummary(user) {
  const { rules, year, settings } = await loadCareContext(user);
  const today = tehranNow().dayKey;
  const role = user.activeRole;
  if (!year) return { today, year: "", cards: [] };
  if (role === "org_unit_manager") {
    const codes = managerSchools(user);
    const forms = await CareForm.find({ academicYear: year, schoolCode: { $in: codes }, dayKey: today }).lean();
    let warning = 0;
    for (const form of forms) warning += (form.rows || []).filter((row) => evaluateClass(row, rules).warning).length;
    const days = weekDayKeys();
    const [weekForms, weekDecisions] = await Promise.all([
      CareForm.find({ academicYear: year, schoolCode: { $in: codes }, dayKey: { $in: days } }).select("dayKey shift schoolCode").lean(),
      CareDecision.find({ schoolCode: { $in: codes }, dayKey: { $in: days }, action: "confirm", scope: { $in: ["class", "school"] } }).select("dayKey scope").lean(),
    ]);
    const week = days.map((dayKey) => {
      const saved = weekForms.filter((form) => form.dayKey === dayKey);
      const confirmed = weekDecisions.filter((item) => item.dayKey === dayKey);
      return {
        dayKey,
        morningSaved: saved.filter((form) => form.shift === "morning").length,
        afternoonSaved: saved.filter((form) => form.shift === "afternoon").length,
        schools: codes.length,
        confirmedClasses: confirmed.filter((item) => item.scope === "class").length,
        confirmedSchools: confirmed.filter((item) => item.scope === "school").length,
      };
    });
    return {
      today,
      year,
      rules: { morningDeadline: rules.morningDeadline, afternoonDeadline: rules.afternoonDeadline },
      week,
      cards: [
        { label: "فرم‌های امروز", value: forms.length },
        { label: "کلاس مشمول تعطیلی (در انتظار تایید منطقه)", value: warning },
        { label: "واحدهای سازمانی", value: codes.length },
      ],
    };
  }
  if (role === "district_head") {
    const home = settings.careHomeDistrict;
    if (!home.showSummary) return { today, year, provinceHome: home, summary: null };
    const report = await districtReport({ districtCode: String(user.districtCode || ""), dayKey: today, rules, academicYear: year });
    const confirmed = report.district.decision?.action === "confirm";
    return {
      today,
      year,
      provinceHome: settings.careHomeDistrict,
      summary: {
        warningClasses: report.warningClasses,
        confirmedClasses: report.confirmedClasses,
        warningSchools: report.warningSchools,
        confirmedSchools: report.confirmedSchools,
        care: report.district.care,
        total: report.district.total,
        regionWaiting: report.district.warning && !confirmed ? 1 : 0,
        regionDone: confirmed ? 1 : 0,
        dayKey: today,
      },
    };
  }
  const report = await provinceReport({ dayKey: today, rules, academicYear: year });
  return {
    today,
    year,
    cards: [
      { label: "کلاس مشمول تعطیلی (در انتظار تایید منطقه)", value: report.warningClasses },
      { label: "کلاس تعطیل (تایید منطقه)", value: report.confirmedClasses },
      { label: "مدرسه مشمول تعطیلی (در انتظار تایید منطقه)", value: report.warningSchools },
      { label: "مدرسه تعطیل (تایید منطقه)", value: report.confirmedSchools },
      { label: "منطقه مشمول تعطیلی (فاقد تایید استان)", value: report.warningDistricts },
      { label: "منطقه تعطیل (تایید استان)", value: report.confirmedDistricts },
      { label: "دانش‌آموز نیازمند مراقبت", value: report.care },
      { label: "درصد مراقبت استان", value: `${report.total ? ((report.care / report.total) * 100).toFixed(1) : "0.0"}٪` },
    ],
  };
}
