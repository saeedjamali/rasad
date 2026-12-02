import * as XLSX from "xlsx";
import { APPLICANT_FIELDS, RESULT_LABELS, ROLE_FROM_FA, ROLE_LABELS, statusLabel } from "./constants";
import { requestCategoryLabel, requestResultDest, requestResultTransferType } from "./requestDisplay";
import { formatDateTime } from "./dates";

export function workbookFromBuffer(buf, opts = {}) {
  const type = Buffer.isBuffer(buf) ? "buffer" : "array";
  return XLSX.read(buf, { type, cellDates: false, ...opts });
}

export function sheetToJson(wb, sheetIndex = 0) {
  const name = wb.SheetNames[sheetIndex];
  return XLSX.utils.sheet_to_json(wb.Sheets[name], { defval: "", raw: true });
}

export function workbookToBuffer(sheets) {
  const wb = XLSX.utils.book_new();
  for (const sheet of sheets || []) {
    const ws = Array.isArray(sheet.rows)
      ? XLSX.utils.json_to_sheet(sheet.rows)
      : XLSX.utils.aoa_to_sheet(sheet.aoa || []);
    if (sheet.cols) ws["!cols"] = sheet.cols;
    XLSX.utils.book_append_sheet(wb, ws, String(sheet.name || "data").slice(0, 31));
  }
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
}

export function jsonToBuffer(rows, sheetName = "data") {
  return workbookToBuffer([{ name: sheetName, rows }]);
}

export function sheetToJsonByName(wb, preferred = []) {
  const names = wb.SheetNames || [];
  const skip = new Set(
    names.filter((n) => /وضعیت|status/i.test(String(n)) && !/نتایج|result|data/i.test(String(n)))
  );
  const wanted = preferred
    .map((n) => names.find((x) => String(x).trim() === n || String(x).includes(n)))
    .find(Boolean);
  const name = wanted || names.find((n) => !skip.has(n)) || names[0];
  if (!name) return [];
  return XLSX.utils.sheet_to_json(wb.Sheets[name], { defval: "", raw: true });
}

export function mapRequestResultRow(row) {
  const g = (...names) => {
    const k = Object.keys(row).find((x) => names.includes(String(x).trim()));
    return k != null ? normalizeCell(row[k]) : "";
  };
  return {
    personnelCode: g("کد پرسنلی", "کد پرسنل", "personnelCode"),
    statusText: g("وضعیت درخواست", "وضعیت", "status"),
    comment: g("توضیحات", "شرح", "توضیح", "comment"),
    destText: g("مقصد نهایی منتقل شده", "مقصد نهایی", "منطقه مقصد نهایی", "resultDest", "dest"),
    transferTypeText: g("نوع انتقال", "نوع‌انتقال", "transferType", "resultTransferType"),
  };
}

export function mapApplicantRow(row) {
  const out = {};
  for (const [key, fa] of APPLICANT_FIELDS) {
    const found = Object.keys(row).find(
      (k) => String(k).trim() === fa || String(k).trim() === key
    );
    if (found != null) out[key] = normalizeCell(row[found]);
  }
  const g = (...names) => {
    const k = Object.keys(row).find((x) => names.includes(String(x).trim()));
    return k != null ? normalizeCell(row[k]) : "";
  };
  if (!out.firstName) out.firstName = g("نام", "نام کوچک", "firstName", "firstname");
  if (!out.lastName) {
    out.lastName = g("نام خانوادگی", "نام‌خانوادگی", "فامیل", "lastName", "lastname");
  }
  if (!out.firstName && !out.lastName) {
    const full = g("نام و نام خانوادگی", "نام کامل", "fullName");
    if (full) {
      const parts = full.trim().split(/\s+/);
      out.firstName = parts[0] || "";
      out.lastName = parts.slice(1).join(" ");
    }
  }
  return out;
}

export function applicantsToRows(list) {
  return list.map((doc) => {
    const row = {};
    for (const [key, fa] of APPLICANT_FIELDS) {
      row[fa] = doc[key] ?? "";
    }
    return row;
  });
}

export function mapUserRow(row) {
  const g = (...names) => {
    const k = Object.keys(row).find((x) => names.includes(String(x).trim()));
    return k != null ? normalizeCell(row[k]) : "";
  };
  const rolesRaw = g("نقش‌ها", "نقشها", "نقش", "roles");
  const roles = String(rolesRaw)
    .split(/[,،|]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => ROLE_FROM_FA[s] || s);
  return {
    mobile: g("شماره همراه", "موبایل", "mobile"),
    personnelCode: g("کد پرسنلی", "personnelCode"),
    fullName: g("نام", "نام کامل", "fullName"),
    roles: roles.length ? roles : ["personnel"],
    districtCode: g("کد منطقه", "districtCode"),
    districtName: g("نام منطقه", "districtName"),
    schoolCode: g("کد واحد سازمانی", "کد مدرسه", "schoolCode", "schoolCodes"),
    provinceCode: g("کد استان", "provinceCode") || "17",
    password: g("رمز", "password"),
    isActive: !["غیرفعال", "0", "false", "no"].includes(g("فعال", "isActive").toLowerCase()),
    isLocked: ["قفل", "قفل شده", "1", "true", "yes"].includes(g("قفل", "isLocked").toLowerCase()),
  };
}

export function mapOrgUnitRow(row) {
  const g = (...names) => {
    const k = Object.keys(row).find((x) => names.includes(String(x).trim()));
    return k != null ? normalizeCell(row[k]) : "";
  };
  return {
    provinceCode: g("کد استان"),
    provinceName: g("نام استان"),
    districtCode: g("کد منطقه"),
    districtName: g("نام منطقه"),
    schoolCode: g("کد مدرسه", "کد واحد سازمانی"),
    schoolName: g("نام مدرسه"),
    adminType: g("نوع اداره"),
    feature: g("ویژگی مدرسه"),
    nature: g("ماهیت مدرسه"),
    location: g("محل مدرسه"),
    gender: g("جنسیت"),
    yearPeriod: g("سال/دوره"),
    academicYear: g("سال تحصیلی", "سال"),
    major: g("رشته"),
    classTitle: g("عنوان کلاس"),
    gradeList: g("لیست پایه"),
    gradeCount: g("تعداد پایه"),
    grade: g("پایه کلاس"),
    level: g("دوره", "دوره کلاس"),
    girlCount: g("تعداد دانش آموز دختر", "تعداد دانش آموز دختر کلاس"),
    boyCount: g("تعداد دانش آموز پسر", "تعداد دانش آموز پسر کلاس"),
    studentCount: g("جمع کل دانش آموزان", "تعداد کل دانش آموز کلاس", "تعداد کل دانش آموزان"),
  };
}

export function orgUnitsToRows(list) {
  return (list || []).map((u) => ({
    "کد استان": u.provinceCode || "",
    "نام استان": u.provinceName || "",
    "کد منطقه": u.districtCode || "",
    "نام منطقه": u.districtName || "",
    "کد مدرسه": u.schoolCode || "",
    "نام مدرسه": u.schoolName || "",
    "نوع اداره": u.adminType || "",
    "ویژگی مدرسه": u.feature || "",
    "ماهیت مدرسه": u.nature || "",
    "محل مدرسه": u.location || "",
    "جنسیت": u.gender || "",
    "سال/دوره": u.yearPeriod || "",
    "سال تحصیلی": u.academicYear || "",
    رشته: u.major || "",
    "عنوان کلاس": u.classTitle || "",
    "لیست پایه": u.gradeList || "",
    "تعداد پایه": u.gradeCount || 0,
    "پایه کلاس": u.grade || "",
    دوره: u.level || "",
    "تعداد دانش آموز دختر": u.girlCount || 0,
    "تعداد دانش آموز پسر": u.boyCount || 0,
    "جمع کل دانش آموزان": u.studentCount || 0,
  }));
}

export function usersToRows(list) {
  return list.map((u) => ({
    "شماره همراه": u.mobile,
    "کد پرسنلی": u.personnelCode,
    نام: u.fullName || "",
    "نقش‌ها": (u.roles || []).map((r) => ROLE_LABELS[r] || r).join("، "),
    "کد منطقه": u.districtCode || "",
    "نام منطقه": u.districtName || "",
    "کد واحد سازمانی": (u.schoolCodes || []).join("، "),
    "کد استان": u.provinceCode || "",
    فعال: u.isActive === false ? "غیرفعال" : "فعال",
    قفل: u.isLocked ? "قفل شده" : "",
  }));
}

export function mapRegionRow(row) {
  const entries = Object.entries(row).map(([k, v]) => [normalizeHeader(k), normalizeCodeOrText(v), k]);
  const pick = (...needles) => {
    const hit = entries.find(([n]) => needles.some((x) => n === x || n.includes(x)));
    return hit ? hit[1] : "";
  };
  let provinceCode = pick("کداستان", "provincecode", "ostancode");
  if (!provinceCode) {
    const byOstan = entries.find(([n]) => n.includes("استان") && n.includes("کد"));
    provinceCode = byOstan ? byOstan[1] : "";
  }
  let districtCode = pick("کدمنطقه", "کدناحیه", "districtcode", "regioncode");
  if (!districtCode) {
    const byDistrict = entries.find(
      ([n]) => (n.includes("منطقه") || n.includes("ناحیه")) && n.includes("کد") && !n.includes("استان")
    );
    districtCode = byDistrict ? byDistrict[1] : "";
  }
  let districtName = pick("ناممنطقه", "نامناحیه", "districtname", "regionname");
  if (!districtName) {
    const byName = entries.find(
      ([n]) => n.includes("نام") && (n.includes("منطقه") || n.includes("ناحیه") || n.length < 8)
    );
    districtName = byName ? byName[1] : pick("نام");
  }
  return {
    provinceCode: provinceCode || "17",
    districtCode,
    districtName,
  };
}

function normalizeHeader(s) {
  return String(s ?? "")
    .replace(/^\uFEFF/, "")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\s_\-–—]/g, "")
    .trim()
    .toLowerCase();
}

function normalizeCodeOrText(v) {
  if (v instanceof Date) return "";
  if (typeof v === "number" && Number.isFinite(v)) return String(Math.round(v));
  const s = String(v ?? "").trim();
  if (!s) return "";
  if (/^\d+(\.0+)?$/.test(s)) return String(Math.round(Number(s)));
  return s;
}

export function mapPersonnelRow(row) {
  const g = (...names) => {
    const k = Object.keys(row).find((x) => names.includes(String(x).trim()));
    return k != null ? normalizeCell(row[k]) : "";
  };
  const full = g("نام و نام خانوادگی", "نام کامل", "fullName");
  let firstName = g("نام", "نام کوچک", "firstName", "firstname");
  let lastName = g("نام خانوادگی", "نام‌خانوادگی", "فامیل", "lastName", "lastname");
  if (!firstName && !lastName && full) {
    const parts = full.trim().split(/\s+/);
    firstName = parts[0] || "";
    lastName = parts.slice(1).join(" ");
  }
  return {
    personnelCode: g("کد پرسنلی", "personnelCode"),
    firstName,
    lastName,
    districtCode: g("کد منطقه", "districtCode"),
    districtName: g("نام منطقه", "منطقه", "districtName", "منطقه محل خدمت", "مبدا"),
  };
}

export function personnelToRows(list) {
  return list.map((p) => ({
    "کد پرسنلی": p.personnelCode || "",
    نام: p.firstName || "",
    "نام خانوادگی": p.lastName || "",
    "کد منطقه": p.districtCode || "",
    "نام منطقه": p.districtName || "",
  }));
}

export function requestsToRows(list) {
  return list.map((r) => ({
    "کد پیگیری": r.trackingCode || "",
    "عنوان درخواست": r.title || "",
    "توضیحات درخواست": r.description || "",
    "کد پرسنلی": r.personnelCode || "",
    نام: r.firstName || "",
    "نام خانوادگی": r.lastName || "",
    "شماره همراه": r.mobile || "",
    "دسته‌بندی": requestCategoryLabel(r),
    "زیر‌دسته": Array.isArray(r.subcategoryTitles) ? r.subcategoryTitles.join("، ") : "",
    "مقصد اولویت 1 ": r.proposedRegionLabel || r.proposedDistrictName || r.proposedDistrictCode || "",
    "منطقه مقصد متقاضی": r.destRegionLabel || r.destDistrict || "",
    "منطقه ارجاع‌شده": r.assignedRegionLabel || r.assignedDistrictName || r.assignedDistrictCode || "",
    وضعیت: statusLabel(r.status, r.result, false),
    "نتیجه نهایی": RESULT_LABELS[r.result] || r.result || "",
    "مقصد نهایی منتقل شده": requestResultDest(r) || "",
    "نوع انتقال": requestResultTransferType(r) || "",
    "تاریخ ثبت": formatDateTime(r.createdAt),
    "به‌روزرسانی": formatDateTime(r.updatedAt),
  }));
}

function normalizeCell(v) {
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "number") return String(v);
  return String(v ?? "").trim();
}
