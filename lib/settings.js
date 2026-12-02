import Setting from "@/models/Setting";
import { REQUEST_EXCEL_ROLES, REQUEST_STATUS_EDIT_ROLES, ROLES, SYSTEM_ACCESS_ROLES } from "./constants";
import { normalizeMaxMainCategories } from "./requestDisplay";
import { normalizeCareRules } from "./careRules";

function normalizeAcademicYear(value) {
  const text = String(value ?? "")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/\s/g, "")
    .replace(/[–—]/g, "-");
  return /^\d{4}-\d{4}$/.test(text) ? text : "";
}

function normalizeRoleFlags(value) {
  const src = value && typeof value === "object" ? value : {};
  return Object.fromEntries(REQUEST_EXCEL_ROLES.map((role) => [role, Boolean(src[role])]));
}

export function normalizeSystemEnabled(value) {
  const src = value && typeof value === "object" && !Array.isArray(value) ? value : null;
  const fallback = value !== false;
  return Object.fromEntries(
    SYSTEM_ACCESS_ROLES.map((role) => [role, src ? src[role] !== false : fallback])
  );
}

export function isRoleSystemEnabled(settings, role) {
  return Boolean(role && settings?.systemEnabled?.[role] !== false);
}

export function isSystemOpen(settings) {
  return SYSTEM_ACCESS_ROLES.some((role) => role !== ROLES.admin && isRoleSystemEnabled(settings, role));
}

export function canExportRequests(role, settings) {
  return Boolean(role && settings?.allowRequestExcelExport?.[role]);
}

export function canReportLookup(role, settings) {
  return Boolean(role && settings?.allowReportLookup?.[role]);
}

function defaultStatusEdit(role) {
  return role === ROLES.admin || role === ROLES.hr_manager;
}

function defaultStatusSms(role) {
  return role === ROLES.admin || role === ROLES.hr_manager;
}

function normalizeStatusEditFlags(value, fallback) {
  const src = value && typeof value === "object" ? value : {};
  return Object.fromEntries(
    REQUEST_STATUS_EDIT_ROLES.map((role) => [
      role,
      src[role] != null ? Boolean(src[role]) : fallback(role),
    ])
  );
}

export function normalizeAcademicYears(value) {
  const list = Array.isArray(value) ? value : String(value || "").split(/[,،\n]/);
  return [...new Set(list.map((item) => normalizeAcademicYear(item)).filter(Boolean))];
}

export function canEditRequestStatus(role, settings) {
  return Boolean(role && settings?.allowRequestStatusEdit?.[role]);
}

export function shouldSmsAfterStatusEdit(role, settings) {
  return Boolean(role && settings?.notifyRequestStatusSms?.[role]);
}

let cache = { at: 0, value: null };

export const DEFAULT_SERVICES = [
  {
    id: "transfer",
    kind: "transfer",
    title: "سرویس رسیدگی به درخواست‌های انتقال",
    description:
      "این سرویس با هدف رسیدگی به درخواست کاربران شرکت‌کننده در فرآیند نقل و انتقال و پیگیری گردش کار کارشناسی در سطح استان و منطقه.",
    enabled: true,
    visible: true,
  },
  {
    id: "care",
    kind: "care",
    title: "فرم آماری دستورالعمل موقت کنترل، پیشگیری و مراقبت",
    description: "ثبت و پایش آمار دانش‌آموزان نیازمند مراقبت به تفکیک کلاس، مدرسه و منطقه.",
    enabled: false,
    visible: false,
  },
];

export function serviceKind(item) {
  const id = String(item?.id || "");
  const title = String(item?.title || "");
  if (item?.kind === "transfer" || item?.kind === "care" || item?.kind === "info") return item.kind;
  if (id === "transfer" || /انتقال/.test(title)) return "transfer";
  if (id === "care" || /مراقبت|فرم آماری/.test(title)) return "care";
  return "info";
}

export function normalizeServices(list) {
  const source = Array.isArray(list) && list.length ? list : DEFAULT_SERVICES;
  const normalized = source.slice(0, 20).map((s, i) => ({
    id: String(s?.id || `s${i + 1}`).slice(0, 40),
    kind: serviceKind(s),
    title: String(s?.title || "").trim().slice(0, 200),
    description: String(s?.description || "").trim().slice(0, 2000),
    enabled: s?.enabled !== false,
    visible: s?.visible !== false,
    order: i,
  })).filter((s) => s.title);
  for (const item of DEFAULT_SERVICES) {
    if (!normalized.some((service) => service.kind === item.kind)) {
      normalized.push({ ...item, order: normalized.length });
    }
  }
  return normalized.map((service, index) => ({ ...service, order: index }));
}

export function normalizeCareHomeDistrict(value) {
  const src = value && typeof value === "object" ? value : {};
  const showSummary = src.showSummary != null ? src.showSummary !== false : src.showProvince !== false;
  return {
    showSummary,
    class: src.class !== false,
    school: src.school !== false,
    region: src.region !== false,
  };
}

function asSettings(doc) {
  const data = doc && typeof doc === "object" ? doc : {};
  return {
    allowNewRequestAfterFinal: Boolean(data.allowNewRequestAfterFinal),
    allowDistrictAddApplicant: Boolean(data.allowDistrictAddApplicant),
    allowPasswordLogin: Boolean(data.allowPasswordLogin),
    smsOnline: data.smsOnline != null ? Boolean(data.smsOnline) : process.env.SMS_DEV !== "true",
    systemEnabled: normalizeSystemEnabled(data.systemEnabled),
    allowRequestSubmit: data.allowRequestSubmit !== false,
    allowMultiMainCategory: Boolean(data.allowMultiMainCategory),
    maxMainCategories: normalizeMaxMainCategories(data.maxMainCategories),
    allowRequestExcelExport: normalizeRoleFlags(data.allowRequestExcelExport),
    allowReportLookup: normalizeRoleFlags(data.allowReportLookup),
    allowRequestStatusEdit: normalizeStatusEditFlags(data.allowRequestStatusEdit, defaultStatusEdit),
    notifyRequestStatusSms: normalizeStatusEditFlags(data.notifyRequestStatusSms, defaultStatusSms),
    academicYears: normalizeAcademicYears(data.academicYears),
    activeAcademicYear: normalizeAcademicYear(data.activeAcademicYear),
    allowDistrictItOrgUnits: Boolean(data.allowDistrictItOrgUnits),
    allowDistrictItUsers: Boolean(data.allowDistrictItUsers),
    services: Array.isArray(data.services) ? normalizeServices(data.services) : normalizeServices(DEFAULT_SERVICES),
    careForm: normalizeCareRules(data.careForm),
    careHomeDistrict: normalizeCareHomeDistrict(data.careHomeDistrict),
    showManagerLoginTicket: data.showManagerLoginTicket !== false,
  };
}

export function clearSettingsCache() {
  cache = { at: 0, value: null };
}

export async function getSettings() {
  if (cache.value && Date.now() - cache.at < 5000) return cache.value;
  const doc = await Setting.findOne({ key: "app" }).lean();
  const value = asSettings(doc);
  cache = { at: Date.now(), value };
  return value;
}

export async function saveSettings(patch = {}) {
  const current = await getSettings();
  const next = { ...current };
  if (patch.allowNewRequestAfterFinal != null) {
    next.allowNewRequestAfterFinal = Boolean(patch.allowNewRequestAfterFinal);
  }
  if (patch.allowDistrictAddApplicant != null) {
    next.allowDistrictAddApplicant = Boolean(patch.allowDistrictAddApplicant);
  }
  if (patch.allowPasswordLogin != null) {
    next.allowPasswordLogin = Boolean(patch.allowPasswordLogin);
  }
  if (patch.smsOnline != null) {
    next.smsOnline = Boolean(patch.smsOnline);
  }
  if (patch.systemEnabled != null) {
    next.systemEnabled = normalizeSystemEnabled(patch.systemEnabled);
  }
  if (patch.allowRequestSubmit != null) {
    next.allowRequestSubmit = Boolean(patch.allowRequestSubmit);
  }
  if (patch.allowMultiMainCategory != null) {
    next.allowMultiMainCategory = Boolean(patch.allowMultiMainCategory);
  }
  if (patch.maxMainCategories != null) {
    next.maxMainCategories = normalizeMaxMainCategories(patch.maxMainCategories);
  }
  if (patch.allowRequestExcelExport != null) {
    next.allowRequestExcelExport = normalizeRoleFlags(patch.allowRequestExcelExport);
  }
  if (patch.allowReportLookup != null) {
    next.allowReportLookup = normalizeRoleFlags(patch.allowReportLookup);
  }
  if (patch.allowRequestStatusEdit != null) {
    next.allowRequestStatusEdit = normalizeStatusEditFlags(patch.allowRequestStatusEdit, defaultStatusEdit);
  }
  if (patch.notifyRequestStatusSms != null) {
    next.notifyRequestStatusSms = normalizeStatusEditFlags(patch.notifyRequestStatusSms, defaultStatusSms);
  }
  if (patch.academicYears != null) {
    next.academicYears = normalizeAcademicYears(patch.academicYears);
  }
  if (patch.activeAcademicYear != null) {
    const year = normalizeAcademicYear(patch.activeAcademicYear);
    next.activeAcademicYear = next.academicYears.includes(year) ? year : "";
  }
  if (patch.allowDistrictItOrgUnits != null) {
    next.allowDistrictItOrgUnits = Boolean(patch.allowDistrictItOrgUnits);
  }
  if (patch.allowDistrictItUsers != null) {
    next.allowDistrictItUsers = Boolean(patch.allowDistrictItUsers);
  }
  if (patch.services != null) {
    next.services = normalizeServices(patch.services);
  }
  if (patch.careForm != null) {
    next.careForm = normalizeCareRules(patch.careForm);
  }
  if (patch.careHomeDistrict != null) {
    next.careHomeDistrict = normalizeCareHomeDistrict(patch.careHomeDistrict);
  }
  if (patch.showManagerLoginTicket != null) {
    next.showManagerLoginTicket = Boolean(patch.showManagerLoginTicket);
  }
  const item = await Setting.findOneAndUpdate({ key: "app" }, { $set: next }, { new: true, upsert: true, setDefaultsOnInsert: true });
  const value = asSettings(item);
  cache = { at: Date.now(), value };
  return value;
}

export function userIsAdmin(user) {
  return (user?.roles || []).includes(ROLES.admin);
}

export async function systemBlockedFor(user, activeRole) {
  const settings = await getSettings();
  if (userIsAdmin(user)) return false;
  if (activeRole) return !isRoleSystemEnabled(settings, activeRole);
  const roles = user?.roles || [];
  return !roles.some((role) => isRoleSystemEnabled(settings, role));
}

export async function publicStatus() {
  const settings = await getSettings();
  return {
    systemEnabled: isSystemOpen(settings),
    systemEnabledByRole: settings.systemEnabled,
    allowPasswordLogin: settings.allowPasswordLogin,
    allowRequestSubmit: settings.allowRequestSubmit !== false,
    services: (settings.services || []).filter((s) => s.visible !== false),
  };
}
