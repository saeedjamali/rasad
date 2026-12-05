"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client";
import Feedback from "@/components/Feedback";
import { REQUEST_EXCEL_ROLES, REQUEST_STATUS_EDIT_ROLES, ROLE_LABELS, SYSTEM_ACCESS_ROLES } from "@/lib/constants";
import { toFaDigits } from "@/lib/dates";
import { CARE_MEASURES, DEFAULT_CARE_FORM, DISTRICT_BASES, SCHOOL_BASES, isFriday, parseDayKey, shiftDayKey, tehranNow, weekdayIndex, weekdayLabels, weekdayName } from "@/lib/careRules";

function HolidayWeek({ value, closedDays, onPick }) {
  const [anchor, setAnchor] = useState(() => tehranNow().dayKey);
  useEffect(() => {
    const parsed = parseDayKey(value);
    if (parsed) setAnchor(parsed.dayKey);
  }, [value]);
  const days = useMemo(() => {
    const index = weekdayIndex(anchor);
    return Array.from({ length: 7 }, (_, i) => shiftDayKey(anchor, i - index));
  }, [anchor]);
  const labels = weekdayLabels();
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-slate-600">
          هفته {toFaDigits(days[0]?.slice(8))} تا {toFaDigits(days[6]?.slice(8))}
        </div>
        <div className="flex gap-2">
          <button type="button" className="btn-outline" onClick={() => setAnchor(shiftDayKey(anchor, -7))}>هفته قبل</button>
          <button type="button" className="btn-outline" onClick={() => setAnchor(tehranNow().dayKey)}>هفته جاری</button>
          <button type="button" className="btn-outline" onClick={() => setAnchor(shiftDayKey(anchor, 7))}>هفته بعد</button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-2 text-center text-xs text-slate-500">
        {labels.map((label) => <div key={label}>{label}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-2">
        {days.map((day) => {
          const selected = day === value;
          const friday = isFriday(day);
          const marked = (closedDays || []).some((token) => String(token).startsWith(`${day}|`));
          const tone = selected
            ? "border-emerald-600 bg-emerald-50 font-bold"
            : friday
              ? "border-violet-300 bg-violet-50 text-violet-900"
              : marked
                ? "border-violet-500 bg-violet-100 font-bold text-violet-950"
                : "border-slate-200 bg-white";
          return (
            <button key={day} type="button" onClick={() => onPick(day)} className={`rounded-xl border p-2 text-sm ${tone}`}>
              <div className="text-[11px] leading-4">{weekdayName(day)}</div>
              <div>{toFaDigits(day.slice(8))}</div>
              {friday ? <div className="text-[10px] text-violet-800">جمعه</div> : null}
              {marked ? <div className="text-[10px] text-violet-800">ثبت شده</div> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function thresholdFields(form, setForm, prefix, unit) {
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
      <label className="text-xs text-slate-500">واحد هشدار
        <select className="input mt-1" value={form[`${prefix}Measure`] || "percent"} onChange={(e) => setForm({ ...form, [`${prefix}Measure`]: e.target.value })}>
          {CARE_MEASURES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>
      <label className="text-xs text-slate-500">تعداد هشدار ({unit})
        <input className="input mt-1" type="number" min="0" value={form[`${prefix}WarningCount`] ?? 0} onChange={(e) => setForm({ ...form, [`${prefix}WarningCount`]: e.target.value })} />
      </label>
      <label className="text-xs text-slate-500">درصد هشدار
        <input className="input mt-1" type="number" min="0" value={form[`${prefix}WarningPercent`] ?? 0} onChange={(e) => setForm({ ...form, [`${prefix}WarningPercent`]: e.target.value })} />
      </label>
      <label className="text-xs text-slate-500">درصد اخطار
        <input className="input mt-1" type="number" min="0" value={form[`${prefix}AlertPercent`] ?? 0} onChange={(e) => setForm({ ...form, [`${prefix}AlertPercent`]: e.target.value })} />
      </label>
    </div>
  );
}

export default function SettingsPage() {
  const [allowNewRequestAfterFinal, setAllowNewRequestAfterFinal] = useState(false);
  const [allowDistrictAddApplicant, setAllowDistrictAddApplicant] = useState(false);
  const [allowPasswordLogin, setAllowPasswordLogin] = useState(false);
  const [smsOnline, setSmsOnline] = useState(false);
  const [systemEnabled, setSystemEnabled] = useState(() =>
    Object.fromEntries(SYSTEM_ACCESS_ROLES.map((role) => [role, true]))
  );
  const [allowRequestSubmit, setAllowRequestSubmit] = useState(true);
  const [allowRequestExcelExport, setAllowRequestExcelExport] = useState(() =>
    Object.fromEntries(REQUEST_EXCEL_ROLES.map((role) => [role, false]))
  );
  const [allowReportLookup, setAllowReportLookup] = useState(() =>
    Object.fromEntries(REQUEST_EXCEL_ROLES.map((role) => [role, false]))
  );
  const [allowRequestStatusEdit, setAllowRequestStatusEdit] = useState(() =>
    Object.fromEntries(REQUEST_STATUS_EDIT_ROLES.map((role) => [role, role === "admin" || role === "hr_manager"]))
  );
  const [notifyRequestStatusSms, setNotifyRequestStatusSms] = useState(() =>
    Object.fromEntries(REQUEST_STATUS_EDIT_ROLES.map((role) => [role, role === "admin" || role === "hr_manager"]))
  );
  const [services, setServices] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [activeAcademicYear, setActiveAcademicYear] = useState("");
  const [yearDraft, setYearDraft] = useState("");
  const [allowDistrictItOrgUnits, setAllowDistrictItOrgUnits] = useState(false);
  const [allowDistrictItUsers, setAllowDistrictItUsers] = useState(false);
  const [careForm, setCareForm] = useState(DEFAULT_CARE_FORM);
  const [holidayDay, setHolidayDay] = useState("");
  const [holidayShift, setHolidayShift] = useState("both");
  const [careHomeDistrict, setCareHomeDistrict] = useState({ showSummary: true, class: true, school: true, region: true });
  const [showManagerLoginTicket, setShowManagerLoginTicket] = useState(true);
  const [msg, setMsg] = useState("");
  const [msgType, setMsgType] = useState("error");
  const [busy, setBusy] = useState(false);

  async function load() {
    const d = await api("/api/settings");
    setAllowNewRequestAfterFinal(Boolean(d.settings?.allowNewRequestAfterFinal));
    setAllowDistrictAddApplicant(Boolean(d.settings?.allowDistrictAddApplicant));
    setAllowPasswordLogin(Boolean(d.settings?.allowPasswordLogin));
    setSmsOnline(Boolean(d.settings?.smsOnline));
    setSystemEnabled(
      Object.fromEntries(
        SYSTEM_ACCESS_ROLES.map((role) => [role, d.settings?.systemEnabled?.[role] !== false])
      )
    );
    setAllowRequestSubmit(d.settings?.allowRequestSubmit !== false);
    setAllowRequestExcelExport(
      Object.fromEntries(
        REQUEST_EXCEL_ROLES.map((role) => [role, Boolean(d.settings?.allowRequestExcelExport?.[role])])
      )
    );
    setAllowReportLookup(
      Object.fromEntries(
        REQUEST_EXCEL_ROLES.map((role) => [role, Boolean(d.settings?.allowReportLookup?.[role])])
      )
    );
    setAllowRequestStatusEdit(
      Object.fromEntries(
        REQUEST_STATUS_EDIT_ROLES.map((role) => [role, Boolean(d.settings?.allowRequestStatusEdit?.[role])])
      )
    );
    setNotifyRequestStatusSms(
      Object.fromEntries(
        REQUEST_STATUS_EDIT_ROLES.map((role) => [role, Boolean(d.settings?.notifyRequestStatusSms?.[role])])
      )
    );
    setServices(Array.isArray(d.settings?.services) ? d.settings.services : []);
    setAcademicYears(Array.isArray(d.settings?.academicYears) ? d.settings.academicYears : []);
    setActiveAcademicYear(d.settings?.activeAcademicYear || "");
    setAllowDistrictItOrgUnits(Boolean(d.settings?.allowDistrictItOrgUnits));
    setAllowDistrictItUsers(Boolean(d.settings?.allowDistrictItUsers));
    setCareForm({ ...DEFAULT_CARE_FORM, ...(d.settings?.careForm || {}) });
    setCareHomeDistrict({
      showSummary: d.settings?.careHomeDistrict?.showSummary !== false && d.settings?.careHomeDistrict?.showProvince !== false,
      class: d.settings?.careHomeDistrict?.class !== false,
      school: d.settings?.careHomeDistrict?.school !== false,
      region: d.settings?.careHomeDistrict?.region !== false,
    });
    setShowManagerLoginTicket(d.settings?.showManagerLoginTicket !== false);
  }

  useEffect(() => {
    load().catch((e) => {
      setMsgType("error");
      setMsg(e.message);
    });
  }, []);

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      await api("/api/settings", {
        method: "PUT",
        body: {
          allowNewRequestAfterFinal,
          allowDistrictAddApplicant,
          allowPasswordLogin,
          smsOnline,
          systemEnabled,
          allowRequestSubmit,
          allowRequestExcelExport,
          allowReportLookup,
          allowRequestStatusEdit,
          notifyRequestStatusSms,
          academicYears,
          activeAcademicYear,
          allowDistrictItOrgUnits,
          allowDistrictItUsers,
          careForm,
          careHomeDistrict,
          showManagerLoginTicket,
          services,
        },
      });
      setMsgType("success");
      setMsg("تنظیمات ذخیره شد");
    } catch (err) {
      setMsgType("error");
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <h1 className="text-2xl font-bold">تنظیمات</h1>
      <form onSubmit={save} className="card p-4 space-y-4">
        <label className="flex items-start gap-3 text-sm leading-7">
          <input
            type="checkbox"
            className="mt-1.5"
            checked={allowNewRequestAfterFinal}
            onChange={(e) => setAllowNewRequestAfterFinal(e.target.checked)}
          />
          <span>
            امکان ثبت درخواست مجدد بعد از بررسی نهایی برای کاربر فراهم شود.
            <span className="block text-xs text-slate-500 mt-1">
              اگر این گزینه فعال باشد، پس از اتمام گردش‌کار یک درخواست، متقاضی می‌تواند درخواست جدیدی ثبت کند. در غیر این صورت ثبت درخواست جدید ممکن نیست.
            </span>
          </span>
        </label>
        <label className="flex items-start gap-3 text-sm leading-7">
          <input
            type="checkbox"
            className="mt-1.5"
            checked={allowRequestSubmit}
            onChange={(e) => setAllowRequestSubmit(e.target.checked)}
          />
          <span>
            ثبت درخواست انتقال در صفحه «درخواست من» فعال باشد.
            <span className="block text-xs text-slate-500 mt-1">
              اگر غیرفعال باشد، سامانه باز است و متقاضی درخواست‌های قبلی و گردش کار را می‌بیند، ولی نمی‌تواند درخواست جدید ثبت کند. ویرایش درخواست جاری یا پاسخ به بازگشت همچنان ممکن است.
            </span>
          </span>
        </label>
        <label className="flex items-start gap-3 text-sm leading-7">
          <input
            type="checkbox"
            className="mt-1.5"
            checked={allowDistrictAddApplicant}
            onChange={(e) => setAllowDistrictAddApplicant(e.target.checked)}
          />
          <span>
            امکان افزودن متقاضی در صفحه متقاضیان برای کارشناس انتقالات منطقه هم فراهم شود.
            <span className="block text-xs text-slate-500 mt-1">
              اگر فعال باشد، کارشناس انتقالات منطقه فقط پرسنل همان منطقه را که هنوز در فهرست متقاضیان نیستند می‌تواند اضافه کند و فقط شماره همراه همان فرد را ویرایش می‌کند. اگر فرد در اطلاعات پرسنل نباشد، امکان افزودن ندارد. مدیر سیستم و کارشناس انتقالات استان بدون این محدودیت کار می‌کنند.
            </span>
          </span>
        </label>
        <label className="flex items-start gap-3 text-sm leading-7">
          <input
            type="checkbox"
            className="mt-1.5"
            checked={allowPasswordLogin}
            onChange={(e) => setAllowPasswordLogin(e.target.checked)}
          />
          <span>
            ورود با رمز عبور فعال باشد.
            <span className="block text-xs text-slate-500 mt-1">
              اگر فعال باشد، کاربران می‌توانند در پروفایل برای خود رمز تعیین کنند و از صفحه ورود با شماره همراه و رمز وارد شوند. ورود با پیامک همچنان در دسترس است. اگر غیرفعال باشد فقط ورود با کد یکبارمصرف ممکن است.
            </span>
          </span>
        </label>
        <label className="flex items-start gap-3 text-sm leading-7">
          <input
            type="checkbox"
            className="mt-1.5"
            checked={smsOnline}
            onChange={(e) => setSmsOnline(e.target.checked)}
          />
          <span>
            ارسال پیامک به‌صورت آنلاین فعال باشد.
            <span className="block text-xs text-slate-500 mt-1">
              اگر فعال باشد، کد ورود و پیامک‌های سامانه از پنل پیامک واقعی ارسال می‌شود. اگر غیرفعال باشد، پیامک ارسال نمی‌شود و کد ورود روی صفحه نمایش داده می‌شود (حالت فعلی آزمایشی).
            </span>
          </span>
        </label>
        <div className="border-t pt-4 space-y-3">
          <div>
            <h2 className="font-bold text-sm">سال تحصیلی</h2>
            <p className="text-xs text-slate-500 mt-1">
              سال‌های تحصیلی برای همه نقش‌ها و سرویس‌ها مشترک است. یکی را به‌عنوان سال فعال انتخاب کنید. قالب هر سال مثل ۱۴۰۵-۱۴۰۶ است.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              className="input max-w-xs"
              placeholder="1405-1406"
              value={yearDraft}
              onChange={(e) => setYearDraft(e.target.value)}
            />
            <button
              type="button"
              className="btn-outline"
              onClick={() => {
                const year = yearDraft.replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/\s/g, "");
                if (!/^\d{4}-\d{4}$/.test(year)) {
                  setMsgType("error");
                  setMsg("سال تحصیلی باید مثل 1405-1406 باشد");
                  return;
                }
                setAcademicYears((list) => (list.includes(year) ? list : [...list, year]));
                setYearDraft("");
                setMsg("");
              }}
            >
              افزودن سال
            </button>
          </div>
          {academicYears.length ? (
            <div className="space-y-2">
              {academicYears.map((year) => (
                <label key={year} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2 text-sm">
                  <span className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="activeAcademicYear"
                      checked={activeAcademicYear === year}
                      onChange={() => setActiveAcademicYear(year)}
                    />
                    {year}
                    {activeAcademicYear === year ? <span className="text-xs text-emerald-700">فعال</span> : null}
                  </span>
                  <button
                    type="button"
                    className="text-red-700 text-xs"
                    onClick={() => {
                      setAcademicYears((list) => list.filter((item) => item !== year));
                      if (activeAcademicYear === year) setActiveAcademicYear("");
                    }}
                  >
                    حذف
                  </button>
                </label>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">سال تحصیلی تعریف نشده است.</p>
          )}
        </div>
        <label className="flex items-start gap-3 text-sm leading-7 border-t pt-4">
          <input
            type="checkbox"
            className="mt-1.5"
            checked={allowDistrictItOrgUnits}
            onChange={(e) => setAllowDistrictItOrgUnits(e.target.checked)}
          />
          <span>
            کارشناس فناوری اداره منطقه بتواند واحدهای سازمانی همان منطقه را ببیند و ویرایش کند.
            <span className="block text-xs text-slate-500 mt-1">
              اگر فعال باشد، منوی اطلاعات واحد سازمانی برای این نقش باز می‌شود و فقط ردیف‌های کد منطقه خودش قابل مشاهده، افزودن و ویرایش است. بارگذاری گروهی اکسل برای این نقش بسته است.
            </span>
          </span>
        </label>
        <label className="flex items-start gap-3 text-sm leading-7">
          <input
            type="checkbox"
            className="mt-1.5"
            checked={allowDistrictItUsers}
            onChange={(e) => setAllowDistrictItUsers(e.target.checked)}
          />
          <span>
            کارشناس فناوری اداره منطقه بتواند کاربران همان منطقه را ببیند و برای واحدهای سازمانی منطقه کاربر اضافه کند.
            <span className="block text-xs text-slate-500 mt-1">
              نقش‌های قابل ثبت: مدیر واحد سازمانی و کارشناس انتقالات منطقه. کد منطقه فقط منطقه خودش است و کد واحد سازمانی فقط از واحدهای همان منطقه انتخاب می‌شود.
            </span>
          </span>
        </label>
        <div className="border-t pt-4 space-y-3">
          <div>
            <h2 className="font-bold text-sm">فرم آماری دستورالعمل موقت کنترل، پیشگیری و مراقبت</h2>
            <p className="text-xs text-slate-500 mt-1">مهلت ثبت همان روز و آستانه هشدار (مشمول تعطیلی) و اخطار (فقط گزارش مدیریتی).</p>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="text-sm">مهلت نوبت صبح
              <input className="input mt-1" value={careForm.morningDeadline} onChange={(e) => setCareForm({ ...careForm, morningDeadline: e.target.value })} placeholder="10:00" />
            </label>
            <label className="text-sm">مهلت نوبت عصر
              <input className="input mt-1" value={careForm.afternoonDeadline} onChange={(e) => setCareForm({ ...careForm, afternoonDeadline: e.target.value })} placeholder="14:00" />
            </label>
          </div>
          <div className="rounded-xl border border-slate-200 p-3 space-y-2">
            <div className="text-sm font-medium">هر کلاس</div>
            <p className="text-xs text-slate-500">مشمولیت کلاس فقط بر اساس تعداد دانش‌آموز نیازمند مراقبت است.</p>
            {thresholdFields(careForm, setCareForm, "class", "دانش‌آموز")}
          </div>
          <div className="rounded-xl border border-slate-200 p-3 space-y-2">
            <div className="text-sm font-medium">هر مدرسه</div>
            <p className="text-xs text-slate-500">مبنا می‌تواند دانش‌آموز، کلاس مشمول تعطیلی، یا هر کدام که زودتر به آستانه برسد باشد. مثلاً ۳۰ درصد کلاس‌ها یا ۳ کلاس.</p>
            <label className="text-xs text-slate-500 block max-w-xs">مبنای محاسبه
              <select className="input mt-1" value={careForm.schoolBasis || "students"} onChange={(e) => setCareForm({ ...careForm, schoolBasis: e.target.value })}>
                {SCHOOL_BASES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
            {careForm.schoolBasis === "classes" ? thresholdFields(careForm, setCareForm, "school", "کلاس") : careForm.schoolBasis === "both" ? (
              <div className="space-y-3">
                <div>
                  <div className="mb-1 text-xs font-medium">دانش‌آموز</div>
                  {thresholdFields(careForm, setCareForm, "school", "دانش‌آموز")}
                </div>
                <div>
                  <div className="mb-1 text-xs font-medium">کلاس مشمول تعطیلی</div>
                  {thresholdFields(careForm, setCareForm, "schoolClass", "کلاس")}
                </div>
              </div>
            ) : thresholdFields(careForm, setCareForm, "school", "دانش‌آموز")}
          </div>
          <div className="rounded-xl border border-slate-200 p-3 space-y-2">
            <div className="text-sm font-medium">هر منطقه</div>
            <p className="text-xs text-slate-500">علاوه بر دانش‌آموز، می‌توان مشمولیت منطقه را با تعداد یا درصد مدرسه‌های مشمول تعطیلی هم سنجید.</p>
            <label className="text-xs text-slate-500 block max-w-xs">مبنای محاسبه
              <select className="input mt-1" value={careForm.districtBasis || "students"} onChange={(e) => setCareForm({ ...careForm, districtBasis: e.target.value })}>
                {DISTRICT_BASES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
            {careForm.districtBasis === "schools" ? thresholdFields(careForm, setCareForm, "district", "مدرسه") : careForm.districtBasis === "both" ? (
              <div className="space-y-3">
                <div>
                  <div className="mb-1 text-xs font-medium">دانش‌آموز</div>
                  {thresholdFields(careForm, setCareForm, "district", "دانش‌آموز")}
                </div>
                <div>
                  <div className="mb-1 text-xs font-medium">مدرسه مشمول تعطیلی</div>
                  {thresholdFields(careForm, setCareForm, "districtSchool", "مدرسه")}
                </div>
              </div>
            ) : thresholdFields(careForm, setCareForm, "district", "دانش‌آموز")}
          </div>
          <div className="rounded-xl border border-slate-200 p-3 space-y-2">
            <div className="text-sm font-medium">تعداد روز تعطیل برای کلاس / مدرسه / منطقه</div>
            <p className="text-xs text-slate-500">پس از تایید، به همین تعداد روزِ بعد تعطیلی ثبت می‌شود. روز تایید جزو این تعداد نیست. جمعه و تعطیل رسمی هم شمرده می‌شود و در آن روزها برای همان کلاس، مدرسه یا منطقه نیازی به ثبت فرم نیست.</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-sm">کلاس
                <input className="input mt-1" type="number" min="0" max="60" value={careForm.classClosureDays ?? 0} onChange={(e) => setCareForm({ ...careForm, classClosureDays: e.target.value })} />
              </label>
              <label className="text-sm">مدرسه
                <input className="input mt-1" type="number" min="0" max="60" value={careForm.schoolClosureDays ?? 0} onChange={(e) => setCareForm({ ...careForm, schoolClosureDays: e.target.value })} />
              </label>
              <label className="text-sm">منطقه
                <input className="input mt-1" type="number" min="0" max="60" value={careForm.districtClosureDays ?? 0} onChange={(e) => setCareForm({ ...careForm, districtClosureDays: e.target.value })} />
              </label>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 p-3 space-y-2">
            <div className="text-sm font-medium">روزهای تعطیل رسمی</div>
            <p className="text-xs text-slate-500">جمعه‌ها همیشه تعطیل است و نیازی به ثبت فرم ندارد. برای بقیه روزها، روز را از تقویم هفته انتخاب کنید و نوبت را مشخص کنید تا مدیر واحد سازمانی در آن نوبت فرم ثبت نکند.</p>
            <HolidayWeek value={holidayDay} closedDays={careForm.closedDays} onPick={setHolidayDay} />
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-xs text-slate-500">تاریخ
                <input className="input mt-1" dir="ltr" placeholder="1405-09-15" value={holidayDay} onChange={(e) => setHolidayDay(e.target.value)} />
              </label>
              <label className="text-xs text-slate-500">نوبت
                <select className="input mt-1" value={holidayShift} onChange={(e) => setHolidayShift(e.target.value)}>
                  <option value="both">صبح و عصر</option>
                  <option value="morning">صبح</option>
                  <option value="afternoon">عصر</option>
                </select>
              </label>
              <button
                type="button"
                className="btn-outline"
                onClick={() => {
                  const day = holidayDay.trim().replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
                  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
                  const token = `${day}|${holidayShift}`;
                  setCareForm((current) => ({
                    ...current,
                    closedDays: (current.closedDays || []).includes(token) ? current.closedDays : [...(current.closedDays || []), token].sort(),
                  }));
                  setHolidayDay("");
                }}
              >
                افزودن روز تعطیل
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {(careForm.closedDays || []).map((token) => {
                const [day, shift] = String(token).split("|");
                const shiftLabel = shift === "morning" ? "صبح" : shift === "afternoon" ? "عصر" : "صبح و عصر";
                return (
                  <span key={token} className="inline-flex items-center gap-2 rounded-full bg-violet-100 px-3 py-1 text-xs text-violet-950">
                    {day} · {shiftLabel}
                    <button type="button" className="text-red-700" onClick={() => setCareForm((current) => ({ ...current, closedDays: (current.closedDays || []).filter((item) => item !== token) }))}>حذف</button>
                  </span>
                );
              })}
              {!(careForm.closedDays || []).length ? <span className="text-xs text-slate-500">روز تعطیل دیگری ثبت نشده است.</span> : null}
            </div>
          </div>
        </div>
        <div className="border-t pt-4 space-y-3">
          <div>
            <h2 className="font-bold text-sm">خلاصه منطقه در صفحه اصلی رئیس اداره منطقه</h2>
            <p className="text-xs text-slate-500 mt-1">
              این گزارش فقط خلاصه منطقه خود رئیس اداره است. اگر بار سرور زیاد شد، نمایش آن را خاموش کنید تا صفحه اصلی این محاسبه را انجام ندهد. کلاس، مدرسه و منطقه را جداگانه می‌توان نشان داد.
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={careHomeDistrict.showSummary}
              onChange={(e) => setCareHomeDistrict((current) => ({ ...current, showSummary: e.target.checked }))}
            />
            نمایش خلاصه منطقه
          </label>
          <div className="grid sm:grid-cols-3 gap-2">
            {[
              ["class", "کلاس"],
              ["school", "مدرسه"],
              ["region", "منطقه"],
            ].map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm">
                <input
                  type="checkbox"
                  checked={careHomeDistrict[key] !== false}
                  disabled={!careHomeDistrict.showSummary}
                  onChange={(e) => setCareHomeDistrict((current) => ({ ...current, [key]: e.target.checked }))}
                />
                {label}
              </label>
            ))}
          </div>
        </div>
        <div className="border-t pt-4 space-y-3">
          <div>
            <h2 className="font-bold text-sm">فرم عدم امکان لاگین مدیر مدرسه</h2>
            <p className="text-xs text-slate-500 mt-1">
              اگر روشن باشد، در صفحه ورود و داخل سرویس فرم آماری، مدیر واحد سازمانی می‌تواند کد پرسنلی، شماره همراه و کد واحد سازمانی را برای کارشناس فناوری منطقه بفرستد.
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={showManagerLoginTicket} onChange={(e) => setShowManagerLoginTicket(e.target.checked)} />
            نمایش فرم در صفحه اصلی
          </label>
        </div>
        <div className="border-t pt-4 space-y-3">
          <div>
            <h2 className="font-bold text-sm">فعال بودن سامانه برای هر نقش</h2>
            <p className="text-xs text-slate-500 mt-1">
              اگر برای نقشی تیک نداشته باشد، آن نقش نمی‌تواند وارد سامانه شود و پیام به‌روزرسانی می‌بیند. مدیر سیستم همیشه می‌تواند وارد شود تا تنظیمات را برگرداند.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            {SYSTEM_ACCESS_ROLES.map((role) => (
              <label key={role} className="flex items-start gap-3 text-sm leading-7 rounded-lg border border-slate-200 px-3 py-2">
                <input
                  type="checkbox"
                  className="mt-1.5"
                  checked={systemEnabled[role] !== false}
                  onChange={(e) =>
                    setSystemEnabled((current) => ({
                      ...current,
                      [role]: e.target.checked,
                    }))
                  }
                />
                <span>{ROLE_LABELS[role]}</span>
              </label>
            ))}
          </div>
        </div>
        <div className="border-t pt-4 space-y-3">
          <div>
            <h2 className="font-bold text-sm">خروجی اکسل درخواست‌ها</h2>
            <p className="text-xs text-slate-500 mt-1">
              برای هر نقش جداگانه مشخص کنید که در صفحه درخواست‌ها دکمه دریافت اکسل نمایش داده شود و بتواند فهرست قابل‌مشاهده خودش را خروجی بگیرد.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            {REQUEST_EXCEL_ROLES.map((role) => (
              <label key={role} className="flex items-start gap-3 text-sm leading-7 rounded-lg border border-slate-200 px-3 py-2">
                <input
                  type="checkbox"
                  className="mt-1.5"
                  checked={Boolean(allowRequestExcelExport[role])}
                  onChange={(e) =>
                    setAllowRequestExcelExport((current) => ({
                      ...current,
                      [role]: e.target.checked,
                    }))
                  }
                />
                <span>{ROLE_LABELS[role]}</span>
              </label>
            ))}
          </div>
        </div>
        <div className="border-t pt-4 space-y-3">
          <div>
            <h2 className="font-bold text-sm">ویرایش وضعیت درخواست</h2>
            <p className="text-xs text-slate-500 mt-1">
              برای هر نقش مشخص کنید که در صفحه جزئیات درخواست بتواند وضعیت را مثل مدیر سیستم عوض کند، و بعد از ذخیره اگر وضعیت «بررسی نهایی» باشد پیامک بررسی نهایی برای پرسنل برود یا نه.
            </p>
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-slate-600">
                  <th className="text-right font-medium px-3 py-2">نقش</th>
                  <th className="text-right font-medium px-3 py-2">ویرایش وضعیت</th>
                  <th className="text-right font-medium px-3 py-2">پیامک به پرسنل بعد از ذخیره بررسی نهایی</th>
                </tr>
              </thead>
              <tbody>
                {REQUEST_STATUS_EDIT_ROLES.map((role) => (
                  <tr key={role} className="border-t border-slate-200">
                    <td className="px-3 py-2">{ROLE_LABELS[role]}</td>
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        checked={Boolean(allowRequestStatusEdit[role])}
                        onChange={(e) => {
                          const on = e.target.checked;
                          setAllowRequestStatusEdit((current) => ({ ...current, [role]: on }));
                          if (!on) {
                            setNotifyRequestStatusSms((current) => ({ ...current, [role]: false }));
                          }
                        }}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        checked={Boolean(notifyRequestStatusSms[role])}
                        disabled={!allowRequestStatusEdit[role]}
                        onChange={(e) =>
                          setNotifyRequestStatusSms((current) => ({
                            ...current,
                            [role]: e.target.checked,
                          }))
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="border-t pt-4 space-y-3">
          <div>
            <h2 className="font-bold text-sm">جستجوی پرونده در گزارش‌ها</h2>
            <p className="text-xs text-slate-500 mt-1">
              اگر برای نقشی فعال باشد، در صفحه گزارش‌ها می‌تواند با کد پرسنلی یا شماره همراه، اطلاعات کامل متقاضی، همه درخواست‌ها و کل گردش کار را ببیند.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            {REQUEST_EXCEL_ROLES.map((role) => (
              <label key={role} className="flex items-start gap-3 text-sm leading-7 rounded-lg border border-slate-200 px-3 py-2">
                <input
                  type="checkbox"
                  className="mt-1.5"
                  checked={Boolean(allowReportLookup[role])}
                  onChange={(e) =>
                    setAllowReportLookup((current) => ({
                      ...current,
                      [role]: e.target.checked,
                    }))
                  }
                />
                <span>{ROLE_LABELS[role]}</span>
              </label>
            ))}
          </div>
        </div>
        <div className="border-t pt-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-sm">سرویس‌های صفحه اصلی</h2>
              <p className="text-xs text-slate-500 mt-1">
                سرویس روشن، گزارش فعال صفحه اصلی است. ترتیب دکمه‌های بالاتر و پایین‌تر، اولویت نمایش در صفحه اصلی است. با برداشتن «نمایش گزارش در صفحه اصلی» همان گزارش مخفی می‌شود.
              </p>
            </div>
            <button
              type="button"
              className="btn-outline shrink-0"
              onClick={() =>
                setServices((list) => [
                  ...list,
                  { id: `s${Date.now()}`, kind: "info", title: "", description: "", enabled: true, visible: true },
                ])
              }
            >
              افزودن سرویس
            </button>
          </div>
          {services.length ? (
            <div className="space-y-3">
              {services.map((s, i) => (
                <div key={s.id || i} className="rounded-lg border border-slate-200 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                          s.enabled !== false
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-red-100 text-red-800"
                        }`}
                        onClick={() =>
                          setServices((list) =>
                            list.map((item, idx) =>
                              idx === i ? { ...item, enabled: item.enabled === false } : item
                            )
                          )
                        }
                      >
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${
                            s.enabled !== false ? "bg-emerald-500" : "bg-red-500"
                          }`}
                        />
                        {s.enabled !== false ? "روشن (فعال)" : "خاموش (غیرفعال)"}
                      </button>
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={s.visible !== false}
                          onChange={(e) =>
                            setServices((list) =>
                              list.map((item, idx) =>
                                idx === i ? { ...item, visible: e.target.checked } : item
                              )
                            )
                          }
                        />
                        نمایش گزارش در صفحه اصلی
                      </label>
                    </div>
                    <div className="flex items-center gap-1">
                      <button type="button" className="btn-outline" disabled={i === 0} onClick={() => setServices((list) => {
                        const next = [...list];
                        [next[i - 1], next[i]] = [next[i], next[i - 1]];
                        return next;
                      })}>بالاتر</button>
                      <button type="button" className="btn-outline" disabled={i === services.length - 1} onClick={() => setServices((list) => {
                        const next = [...list];
                        [next[i + 1], next[i]] = [next[i], next[i + 1]];
                        return next;
                      })}>پایین‌تر</button>
                      <button
                        type="button"
                        className="btn-danger"
                        onClick={() => setServices((list) => list.filter((_, idx) => idx !== i))}
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                  <input
                    className="input"
                    placeholder="عنوان سرویس"
                    value={s.title || ""}
                    onChange={(e) =>
                      setServices((list) =>
                        list.map((item, idx) => (idx === i ? { ...item, title: e.target.value } : item))
                      )
                    }
                    required={s.visible !== false}
                  />
                  <select
                    className="input"
                    value={s.kind || "info"}
                    onChange={(e) =>
                      setServices((list) =>
                        list.map((item, idx) => (idx === i ? { ...item, kind: e.target.value } : item))
                      )
                    }
                  >
                    <option value="transfer">گزارش وضعیت درخواست‌های انتقال</option>
                    <option value="care">گزارش فرم آماری دستورالعمل موقت کنترل، پیشگیری و مراقبت</option>
                    <option value="info">فقط معرفی، بدون گزارش</option>
                  </select>
                  <textarea
                    className="input min-h-24"
                    placeholder="شرح سرویس"
                    value={s.description || ""}
                    onChange={(e) =>
                      setServices((list) =>
                        list.map((item, idx) =>
                          idx === i ? { ...item, description: e.target.value } : item
                        )
                      )
                    }
                  />
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">سرویسی تعریف نشده است.</p>
          )}
        </div>
        <button className="btn-primary" disabled={busy}>
          {busy ? "در حال ذخیره..." : "ذخیره تنظیمات"}
        </button>
        <Feedback message={msg} type={msgType} />
      </form>
    </div>
  );
}
