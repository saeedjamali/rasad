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

export const DEFAULT_CARE_FORM = {
  morningDeadline: "10:00",
  afternoonDeadline: "14:00",
  classMeasure: "both",
  classWarningCount: 6,
  classWarningPercent: 20,
  classAlertPercent: 50,
  schoolMeasure: "percent",
  schoolWarningCount: 0,
  schoolWarningPercent: 20,
  schoolAlertPercent: 50,
  districtMeasure: "percent",
  districtWarningCount: 0,
  districtWarningPercent: 20,
  districtAlertPercent: 50,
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
    schoolMeasure: measure(src.schoolMeasure, base.schoolMeasure),
    schoolWarningCount: clampNumber(src.schoolWarningCount, base.schoolWarningCount),
    schoolWarningPercent: clampNumber(src.schoolWarningPercent, base.schoolWarningPercent),
    schoolAlertPercent: clampNumber(src.schoolAlertPercent, base.schoolAlertPercent),
    districtMeasure: measure(src.districtMeasure, base.districtMeasure),
    districtWarningCount: clampNumber(src.districtWarningCount, base.districtWarningCount),
    districtWarningPercent: clampNumber(src.districtWarningPercent, base.districtWarningPercent),
    districtAlertPercent: clampNumber(src.districtAlertPercent, base.districtAlertPercent),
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

export function editWindow({ dayKey, shift, locked, rules, now = tehranNow() }) {
  if (locked) return { ok: false, reason: "پس از تایید رییس اداره، ویرایش این فرم بسته است." };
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
  return evaluateBucket(care, total, rules.schoolMeasure, rules.schoolWarningCount, rules.schoolWarningPercent, rules.schoolAlertPercent);
}

export function evaluateDistrict(schools, rules) {
  const total = schools.reduce((sum, school) => sum + Number(school.total || 0), 0);
  const care = schools.reduce((sum, school) => sum + Number(school.care || 0), 0);
  return evaluateBucket(
    care,
    total,
    rules.districtMeasure,
    rules.districtWarningCount,
    rules.districtWarningPercent,
    rules.districtAlertPercent
  );
}
