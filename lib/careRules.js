import { toGregorian, toJalaali, jalaaliMonthLength } from "jalaali-js";

export const CARE_SHIFTS = [
  { id: "morning", label: "صبح" },
  { id: "afternoon", label: "عصر" },
];

export const CARE_MEASURES = [
  { id: "count", label: "تعداد" },
  { id: "percent", label: "درصد" },
  { id: "both", label: "تعداد یا درصد" },
];

export const SCHOOL_BASES = [
  { id: "students", label: "دانش‌آموز" },
  { id: "classes", label: "کلاس" },
  { id: "both", label: "دانش‌آموز یا کلاس" },
];

export const DISTRICT_BASES = [
  { id: "students", label: "دانش‌آموز" },
  { id: "schools", label: "مدرسه" },
  { id: "both", label: "دانش‌آموز یا مدرسه" },
];

export const DEFAULT_CARE_FORM = {
  morningDeadline: "10:00",
  afternoonDeadline: "14:00",
  classMeasure: "both",
  classWarningCount: 6,
  classWarningPercent: 20,
  classAlertPercent: 50,
  schoolBasis: "students",
  schoolMeasure: "percent",
  schoolWarningCount: 0,
  schoolWarningPercent: 20,
  schoolAlertPercent: 50,
  schoolClassMeasure: "percent",
  schoolClassWarningCount: 0,
  schoolClassWarningPercent: 30,
  schoolClassAlertPercent: 50,
  districtBasis: "students",
  districtMeasure: "percent",
  districtWarningCount: 0,
  districtWarningPercent: 20,
  districtAlertPercent: 50,
  districtSchoolMeasure: "percent",
  districtSchoolWarningCount: 0,
  districtSchoolWarningPercent: 30,
  districtSchoolAlertPercent: 50,
  classClosureDays: 0,
  schoolClosureDays: 0,
  districtClosureDays: 0,
  closedDays: [],
};

const FA_MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
const FA_WEEKDAYS = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"];

export function careRowKey(row) {
  return [row?.grade, row?.classTitle, row?.major].map((part) => String(part || "").trim()).join("|");
}

function clampNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function clock(value, fallback) {
  const m = String(value || "").trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallback;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return fallback;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

function measure(value, fallback) {
  return CARE_MEASURES.some((item) => item.id === value) ? value : fallback;
}

function basis(value, list, fallback) {
  return list.some((item) => item.id === value) ? value : fallback;
}

function normalizeClosedDays(value) {
  const out = [];
  for (const item of Array.isArray(value) ? value : []) {
    const raw = typeof item === "string" ? item : `${item?.dayKey || ""}|${item?.shift || "both"}`;
    const [dayKey, shiftRaw] = String(raw).split("|");
    const parsed = parseDayKey(dayKey);
    const shift = shiftRaw === "morning" || shiftRaw === "afternoon" || shiftRaw === "both" ? shiftRaw : "both";
    if (!parsed) continue;
    const token = `${parsed.dayKey}|${shift}`;
    if (!out.includes(token)) out.push(token);
  }
  return out.sort();
}

export function normalizeCareRules(input) {
  const src = input && typeof input === "object" ? input : {};
  const base = DEFAULT_CARE_FORM;
  return {
    morningDeadline: clock(src.morningDeadline, base.morningDeadline),
    afternoonDeadline: clock(src.afternoonDeadline, base.afternoonDeadline),
    classMeasure: measure(src.classMeasure, base.classMeasure),
    classWarningCount: clampNumber(src.classWarningCount, base.classWarningCount),
    classWarningPercent: clampNumber(src.classWarningPercent, base.classWarningPercent),
    classAlertPercent: clampNumber(src.classAlertPercent, base.classAlertPercent),
    schoolBasis: basis(src.schoolBasis, SCHOOL_BASES, base.schoolBasis),
    schoolMeasure: measure(src.schoolMeasure, base.schoolMeasure),
    schoolWarningCount: clampNumber(src.schoolWarningCount, base.schoolWarningCount),
    schoolWarningPercent: clampNumber(src.schoolWarningPercent, base.schoolWarningPercent),
    schoolAlertPercent: clampNumber(src.schoolAlertPercent, base.schoolAlertPercent),
    schoolClassMeasure: measure(src.schoolClassMeasure, base.schoolClassMeasure),
    schoolClassWarningCount: clampNumber(src.schoolClassWarningCount, base.schoolClassWarningCount),
    schoolClassWarningPercent: clampNumber(src.schoolClassWarningPercent, base.schoolClassWarningPercent),
    schoolClassAlertPercent: clampNumber(src.schoolClassAlertPercent, base.schoolClassAlertPercent),
    districtBasis: basis(src.districtBasis, DISTRICT_BASES, base.districtBasis),
    districtMeasure: measure(src.districtMeasure, base.districtMeasure),
    districtWarningCount: clampNumber(src.districtWarningCount, base.districtWarningCount),
    districtWarningPercent: clampNumber(src.districtWarningPercent, base.districtWarningPercent),
    districtAlertPercent: clampNumber(src.districtAlertPercent, base.districtAlertPercent),
    districtSchoolMeasure: measure(src.districtSchoolMeasure, base.districtSchoolMeasure),
    districtSchoolWarningCount: clampNumber(src.districtSchoolWarningCount, base.districtSchoolWarningCount),
    districtSchoolWarningPercent: clampNumber(src.districtSchoolWarningPercent, base.districtSchoolWarningPercent),
    districtSchoolAlertPercent: clampNumber(src.districtSchoolAlertPercent, base.districtSchoolAlertPercent),
    classClosureDays: Math.min(60, Math.floor(clampNumber(src.classClosureDays, base.classClosureDays))),
    schoolClosureDays: Math.min(60, Math.floor(clampNumber(src.schoolClosureDays, base.schoolClosureDays))),
    districtClosureDays: Math.min(60, Math.floor(clampNumber(src.districtClosureDays, base.districtClosureDays))),
    closedDays: normalizeClosedDays(src.closedDays),
  };
}

export function pad2(n) {
  return String(n).padStart(2, "0");
}

export function dayKeyFromParts(jy, jm, jd) {
  return `${jy}-${pad2(jm)}-${pad2(jd)}`;
}

export function parseDayKey(value) {
  const m = String(value || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const jy = Number(m[1]);
  const jm = Number(m[2]);
  const jd = Number(m[3]);
  if (jm < 1 || jm > 12 || jd < 1 || jd > jalaaliMonthLength(jy, jm)) return null;
  return { jy, jm, jd, dayKey: dayKeyFromParts(jy, jm, jd) };
}

export function formatDayKey(dayKey) {
  const p = parseDayKey(dayKey);
  if (!p) return "—";
  return `${p.jy}/${pad2(p.jm)}/${pad2(p.jd)}`;
}

export function weekdayName(dayKey) {
  const p = parseDayKey(dayKey);
  if (!p) return "";
  return FA_WEEKDAYS[weekdayIndex(dayKey)] || "";
}

export function formatDayTitle(dayKey) {
  const name = weekdayName(dayKey);
  const date = formatDayKey(dayKey);
  return name ? `${name} ${date}` : date;
}

export function monthLabel(jy, jm) {
  return `${FA_MONTHS[jm - 1] || ""} ${jy}`;
}

export function weekdayLabels() {
  return FA_WEEKDAYS;
}

export function tehranNow(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const g = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const gy = Number(g.year);
  const gm = Number(g.month);
  const gd = Number(g.day);
  const j = toJalaali(gy, gm, gd);
  const weekday = new Date(Date.UTC(gy, gm - 1, gd)).getUTCDay();
  return {
    gy, gm, gd,
    hour: Number(g.hour),
    minute: Number(g.minute),
    jy: j.jy,
    jm: j.jm,
    jd: j.jd,
    dayKey: dayKeyFromParts(j.jy, j.jm, j.jd),
    weekday,
  };
}

function addGregorianDays(gy, gm, gd, days) {
  const dt = new Date(Date.UTC(gy, gm - 1, gd + days));
  return { gy: dt.getUTCFullYear(), gm: dt.getUTCMonth() + 1, gd: dt.getUTCDate() };
}

export function shiftDayKey(dayKey, delta) {
  const p = parseDayKey(dayKey);
  if (!p) return "";
  const g = toGregorian(p.jy, p.jm, p.jd);
  const next = addGregorianDays(g.gy, g.gm, g.gd, delta);
  const j = toJalaali(next.gy, next.gm, next.gd);
  return dayKeyFromParts(j.jy, j.jm, j.jd);
}

export function weekDayKeys(anchor = tehranNow()) {
  const sinceSaturday = (anchor.weekday + 1) % 7;
  return Array.from({ length: 7 }, (_, i) => shiftDayKey(anchor.dayKey, i - sinceSaturday));
}

export function monthDayKeys(jy, jm) {
  const len = jalaaliMonthLength(jy, jm);
  return Array.from({ length: len }, (_, i) => dayKeyFromParts(jy, jm, i + 1));
}

export function weekdayIndex(dayKey) {
  const p = parseDayKey(dayKey);
  if (!p) return 0;
  const g = toGregorian(p.jy, p.jm, p.jd);
  const sunday = new Date(Date.UTC(g.gy, g.gm - 1, g.gd)).getUTCDay();
  return (sunday + 1) % 7;
}

function minutes(clockValue) {
  const [h, m] = String(clockValue || "00:00").split(":").map(Number);
  return h * 60 + m;
}

export function followingClosureDays(anchorDay, count) {
  const total = Math.max(0, Math.min(60, Math.floor(Number(count) || 0)));
  const days = [];
  let cursor = anchorDay;
  for (let i = 0; i < total; i += 1) {
    cursor = shiftDayKey(cursor, 1);
    if (!cursor) break;
    days.push(cursor);
  }
  return days;
}

export function closureDayTokens(anchorDay, count) {
  const tokens = [];
  for (const day of followingClosureDays(anchorDay, count)) {
    tokens.push(`${day}|morning`, `${day}|afternoon`);
  }
  return tokens;
}

export function isFriday(dayKey) {
  return weekdayIndex(dayKey) === 6;
}

export function closedShiftsForDay(dayKey, rules) {
  const shifts = new Set();
  if (isFriday(dayKey)) {
    shifts.add("morning");
    shifts.add("afternoon");
  }
  for (const token of rules?.closedDays || []) {
    const [day, shift] = String(token).split("|");
    if (day !== dayKey) continue;
    if (shift === "morning" || shift === "both") shifts.add("morning");
    if (shift === "afternoon" || shift === "both") shifts.add("afternoon");
  }
  return [...shifts];
}

export function editWindow({ dayKey, shift, locked, rules, now = tehranNow() }) {
  if (locked) return { ok: false, reason: "پس از تایید رییس اداره، ویرایش این فرم بسته است." };
  if (dayKey && dayKey === now.dayKey && closedShiftsForDay(dayKey, rules).includes(shift)) {
    return {
      ok: false,
      reason: isFriday(dayKey)
        ? "جمعه تعطیل است و نیازی به ثبت فرم نیست."
        : "این نوبت تعطیل رسمی است و نیازی به ثبت فرم نیست.",
    };
  }
  if (!dayKey || dayKey !== now.dayKey) return { ok: false, reason: "ثبت و ویرایش فقط برای امروز و تا ساعت تعیین‌شده ممکن است." };
  const deadline = shift === "afternoon" ? rules.afternoonDeadline : rules.morningDeadline;
  if (now.hour * 60 + now.minute > minutes(deadline)) {
    return { ok: false, reason: `مهلت نوبت ${shift === "afternoon" ? "عصر" : "صبح"} تا ساعت ${deadline} است.` };
  }
  return { ok: true, reason: "" };
}

function hit(measureId, care, total, countLimit, percentLimit) {
  const pct = total > 0 ? (care / total) * 100 : 0;
  const byCount = Number(countLimit) > 0 && care >= Number(countLimit);
  const byPercent = Number(percentLimit) > 0 && pct >= Number(percentLimit);
  if (measureId === "count") return byCount;
  if (measureId === "both") return byCount || byPercent;
  return byPercent;
}

export function evaluateBucket(care, total, measureId, countLimit, percentLimit, alertPercent) {
  const safeTotal = Math.max(0, Number(total) || 0);
  const safeCare = Math.max(0, Number(care) || 0);
  const percent = safeTotal > 0 ? (safeCare / safeTotal) * 100 : 0;
  return {
    care: safeCare,
    total: safeTotal,
    percent,
    warning: hit(measureId, safeCare, safeTotal, countLimit, percentLimit),
    alert: Number(alertPercent) > 0 && percent >= Number(alertPercent),
  };
}

export function evaluateClass(row, rules) {
  const total = Number(row.girlCount || 0) + Number(row.boyCount || 0);
  return evaluateBucket(
    row.careCount,
    total,
    rules.classMeasure,
    rules.classWarningCount,
    rules.classWarningPercent,
    rules.classAlertPercent
  );
}

export function evaluateSchool(rows, rules) {
  const total = rows.reduce((sum, row) => sum + Number(row.girlCount || 0) + Number(row.boyCount || 0), 0);
  const care = rows.reduce((sum, row) => sum + Number(row.careCount || 0), 0);
  const students = evaluateBucket(care, total, rules.schoolMeasure, rules.schoolWarningCount, rules.schoolWarningPercent, rules.schoolAlertPercent);
  const classTotal = rows.length;
  const classCare = rows.filter((row) => evaluateClass(row, rules).warning).length;
  const shared = (rules.schoolBasis || "students") !== "both";
  const classes = evaluateBucket(
    classCare,
    classTotal,
    shared ? rules.schoolMeasure : rules.schoolClassMeasure,
    shared ? rules.schoolWarningCount : rules.schoolClassWarningCount,
    shared ? rules.schoolWarningPercent : rules.schoolClassWarningPercent,
    shared ? rules.schoolAlertPercent : rules.schoolClassAlertPercent
  );
  const basisId = rules.schoolBasis || "students";
  if (basisId === "classes") {
    return {
      ...classes,
      basis: "classes",
      studentCare: students.care,
      studentTotal: students.total,
      studentPercent: students.percent,
    };
  }
  if (basisId === "both") {
    return {
      ...students,
      basis: "both",
      warning: students.warning || classes.warning,
      alert: students.alert || classes.alert,
      classCare: classes.care,
      classTotal: classes.total,
      classPercent: classes.percent,
      classWarning: classes.warning,
    };
  }
  return { ...students, basis: "students" };
}

export function evaluateDistrict(schools, rules) {
  const total = schools.reduce((sum, school) => sum + Number(school.enrolled || 0), 0);
  const care = schools.reduce((sum, school) => sum + Number(school.studentCare ?? school.care ?? 0), 0);
  const students = evaluateBucket(
    care,
    total,
    rules.districtMeasure,
    rules.districtWarningCount,
    rules.districtWarningPercent,
    rules.districtAlertPercent
  );
  const schoolTotal = schools.length;
  const schoolCare = schools.filter((school) => school.warning).length;
  const shared = (rules.districtBasis || "students") !== "both";
  const bySchool = evaluateBucket(
    schoolCare,
    schoolTotal,
    shared ? rules.districtMeasure : rules.districtSchoolMeasure,
    shared ? rules.districtWarningCount : rules.districtSchoolWarningCount,
    shared ? rules.districtWarningPercent : rules.districtSchoolWarningPercent,
    shared ? rules.districtAlertPercent : rules.districtSchoolAlertPercent
  );
  const basisId = rules.districtBasis || "students";
  if (basisId === "schools") {
    return {
      care: students.care,
      total: students.total,
      percent: students.percent,
      warning: bySchool.warning,
      alert: bySchool.alert,
      basis: "schools",
      eligibilityCare: bySchool.care,
      eligibilityTotal: bySchool.total,
      eligibilityPercent: bySchool.percent,
    };
  }
  if (basisId === "both") {
    return {
      ...students,
      basis: "both",
      warning: students.warning || bySchool.warning,
      alert: students.alert || bySchool.alert,
      eligibilityCare: bySchool.care,
      eligibilityTotal: bySchool.total,
      eligibilityPercent: bySchool.percent,
      schoolWarning: bySchool.warning,
    };
  }
  return { ...students, basis: "students", eligibilityPercent: students.percent };
}
