import { ROLES } from "./constants";
import { ORG_GRADES } from "./orgUnitLookups";
import { getSettings } from "./settings";
import OrgUnit from "@/models/OrgUnit";

export function digitsOnly(value) {
  return String(value ?? "")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/\D/g, "");
}

export function parseSchoolCodes(value) {
  const parts = Array.isArray(value) ? value : String(value ?? "").split(/[,،;|\s]+/);
  return [...new Set(parts.map((part) => digitsOnly(part)).filter(Boolean))];
}

export function normalizeAcademicYear(value) {
  const text = String(value ?? "")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/\s/g, "")
    .replace(/[–—]/g, "-");
  return /^\d{4}-\d{4}$/.test(text) ? text : "";
}

function countOf(value) {
  const n = Number(digitsOnly(value) || value);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

const ORG_UNIT_FIELDS = [
  "provinceCode",
  "provinceName",
  "districtCode",
  "districtName",
  "schoolCode",
  "schoolName",
  "adminType",
  "feature",
  "nature",
  "location",
  "gender",
  "yearPeriod",
  "academicYear",
  "major",
  "classTitle",
  "gradeList",
  "gradeCount",
  "grade",
  "level",
  "girlCount",
  "boyCount",
  "studentCount",
];

export function applyDistrictItClass(existing, body = {}) {
  const classTitle = String(body.classTitle || "").trim();
  if (!classTitle) return { error: "عنوان کلاس لازم است" };
  const girlCount = countOf(body.girlCount);
  const boyCount = countOf(body.boyCount);
  const base = existing?.toObject ? existing.toObject() : existing || {};
  const value = {};
  for (const key of ORG_UNIT_FIELDS) value[key] = base[key] ?? "";
  value.gradeCount = countOf(base.gradeCount);
  value.girlCount = girlCount;
  value.boyCount = boyCount;
  value.classTitle = classTitle;
  value.studentCount = girlCount + boyCount;
  return { error: null, value };
}

export function normalizeOrgUnit(body = {}) {
  const schoolCode = digitsOnly(body.schoolCode);
  if (!/^\d{8}$/.test(schoolCode)) return { error: "کد مدرسه باید ۸ رقم باشد" };
  const provinceCode = digitsOnly(body.provinceCode);
  if (provinceCode && !/^\d{2}$/.test(provinceCode)) return { error: "کد استان باید ۲ رقم باشد" };
  const districtCode = digitsOnly(body.districtCode);
  if (districtCode && !/^\d{4}$/.test(districtCode)) return { error: "کد منطقه باید ۴ رقم باشد" };
  const academicYear = String(body.academicYear || "").trim();
  const year = academicYear ? normalizeAcademicYear(academicYear) : "";
  if (academicYear && !year) return { error: "سال تحصیلی باید مثل ۱۴۰۵-۱۴۰۶ باشد" };
  const gradeCount = countOf(body.gradeCount);
  if (gradeCount > 9) return { error: "تعداد پایه باید یک رقم باشد" };
  return {
    error: null,
    value: {
      provinceCode,
      provinceName: String(body.provinceName || "").trim(),
      districtCode,
      districtName: String(body.districtName || "").trim(),
      schoolCode,
      schoolName: String(body.schoolName || "").trim(),
      adminType: String(body.adminType || "").trim(),
      feature: String(body.feature || "").trim(),
      nature: String(body.nature || "").trim(),
      location: String(body.location || "").trim(),
      gender: String(body.gender || "").trim(),
      yearPeriod: String(body.yearPeriod || "").trim(),
      academicYear: year,
      major: String(body.major || "").trim(),
      classTitle: String(body.classTitle || "").trim(),
      gradeList: String(body.gradeList || "").trim(),
      gradeCount,
      grade: String(body.grade || "").trim(),
      level: String(body.level || "").trim(),
      girlCount: countOf(body.girlCount),
      boyCount: countOf(body.boyCount),
      studentCount: countOf(body.girlCount) + countOf(body.boyCount),
    },
  };
}

function sumField(rows, key) {
  return (rows || []).reduce((n, row) => n + (Number(row?.[key]) || 0), 0);
}

function gradeRank(grade) {
  const i = ORG_GRADES.indexOf(grade);
  return i === -1 ? ORG_GRADES.length + 1 : i;
}

export function groupOrgUnitSchools(rows) {
  const schools = new Map();
  for (const row of rows || []) {
    const code = row.schoolCode || "";
    if (!schools.has(code)) {
      schools.set(code, {
        schoolCode: code,
        schoolName: row.schoolName || "",
        districtCode: row.districtCode || "",
        districtName: row.districtName || "",
        provinceCode: row.provinceCode || "",
        provinceName: row.provinceName || "",
        profile: row,
        classes: [],
      });
    }
    const school = schools.get(code);
    if (!school.schoolName && row.schoolName) school.schoolName = row.schoolName;
    school.classes.push(row);
  }
  return [...schools.values()].map((school) => {
    const byGrade = new Map();
    for (const row of school.classes) {
      const grade = String(row.grade || "").trim() || "بدون پایه";
      if (!byGrade.has(grade)) byGrade.set(grade, []);
      byGrade.get(grade).push(row);
    }
    const grades = [...byGrade.entries()]
      .sort((a, b) => gradeRank(a[0]) - gradeRank(b[0]) || a[0].localeCompare(b[0], "fa"))
      .map(([grade, items]) => {
        const byTitle = new Map();
        for (const item of items) {
          const title = String(item.classTitle || "").trim() || "بدون عنوان";
          if (!byTitle.has(title)) byTitle.set(title, []);
          byTitle.get(title).push(item);
        }
        return {
          grade,
          classCount: items.length,
          girlCount: sumField(items, "girlCount"),
          boyCount: sumField(items, "boyCount"),
          studentCount: sumField(items, "studentCount"),
          titles: [...byTitle.entries()].map(([title, list]) => ({
            title,
            count: list.length,
            girlCount: sumField(list, "girlCount"),
            boyCount: sumField(list, "boyCount"),
            studentCount: sumField(list, "studentCount"),
            rows: list,
          })),
        };
      });
    const levels = [...new Set(school.classes.map((row) => String(row.level || "").trim()).filter(Boolean))];
    const academicYears = [
      ...new Set(school.classes.map((row) => String(row.academicYear || "").trim()).filter(Boolean)),
    ];
    return {
      schoolCode: school.schoolCode,
      schoolName: school.schoolName,
      districtCode: school.districtCode,
      districtName: school.districtName,
      provinceCode: school.provinceCode,
      provinceName: school.provinceName,
      levels,
      level: levels.join("، "),
      academicYear: academicYears.join("، "),
      profile: school.profile,
      classCount: school.classes.length,
      girlCount: sumField(school.classes, "girlCount"),
      boyCount: sumField(school.classes, "boyCount"),
      studentCount: sumField(school.classes, "studentCount"),
      grades,
    };
  });
}

export function orgUnitMatchKey(doc) {
  return [doc.schoolCode, doc.academicYear, doc.classTitle, doc.grade, doc.major].join("|");
}

export async function orgUnitScope(user, role) {
  if (role === ROLES.admin) return { ok: true, filter: {} };
  const settings = await getSettings();
  if (role === ROLES.district_it && settings.allowDistrictItOrgUnits && user?.districtCode) {
    return { ok: true, filter: { districtCode: user.districtCode }, districtCode: user.districtCode };
  }
  return { ok: false };
}

export const DISTRICT_IT_ASSIGNABLE_ROLES = [ROLES.org_unit_manager, ROLES.district_transfer];

const DISTRICT_IT_HIGHER_ROLES = [
  ROLES.admin,
  ROLES.director_general,
  ROLES.hr_manager,
  ROLES.province_planning,
  ROLES.province_transfer,
  ROLES.district_head,
];

export async function districtUserScope(user, role) {
  if (role === ROLES.admin) return { ok: true, mode: "admin" };
  const settings = await getSettings();
  if (role === ROLES.district_it && settings.allowDistrictItUsers && user?.districtCode) {
    return { ok: true, mode: "district", districtCode: String(user.districtCode) };
  }
  return { ok: false };
}

export async function districtUserFilter(districtCode) {
  const code = String(districtCode || "").trim();
  const schools = code
    ? (await OrgUnit.distinct("schoolCode", { districtCode: code })).map((item) => String(item)).filter(Boolean)
    : [];
  const or = [{ districtCode: code, roles: { $in: DISTRICT_IT_ASSIGNABLE_ROLES } }];
  if (schools.length) or.push({ schoolCodes: { $in: schools } });
  return {
    $and: [
      { $or: or },
      { roles: { $nin: DISTRICT_IT_HIGHER_ROLES } },
    ],
  };
}

export async function prepareDistrictUser(body, districtCode) {
  const roles = [...new Set((body.roles || []).filter((role) => DISTRICT_IT_ASSIGNABLE_ROLES.includes(role)))];
  if (!roles.length) return { error: "فقط نقش مدیر واحد سازمانی یا کارشناس انتقالات منطقه قابل ثبت است" };
  const codes = parseSchoolCodes(body.schoolCodes);
  if (roles.includes(ROLES.org_unit_manager) && !codes.length) {
    return { error: "برای مدیر واحد سازمانی حداقل یک کد واحد سازمانی از منطقه خودتان لازم است" };
  }
  if (codes.length) {
    const found = await OrgUnit.distinct("schoolCode", { districtCode: String(districtCode), schoolCode: { $in: codes } });
    const known = new Set(found.map(String));
    const missing = codes.filter((code) => !known.has(code));
    if (missing.length) return { error: `این کدهای واحد سازمانی در منطقه شما ثبت نشده است: ${missing.join("، ")}` };
  }
  return { roles, schoolCodes: codes, districtCode: String(districtCode) };
}
