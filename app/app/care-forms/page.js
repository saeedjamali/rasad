"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/client";
import Feedback from "@/components/Feedback";
import { toFaDigits } from "@/lib/dates";
import { CARE_SHIFTS, evaluateClass, evaluateSchool, formatDayTitle, monthDayKeys, monthLabel, shiftDayKey, tehranNow, weekdayIndex, weekdayLabels, weekdayName } from "@/lib/careRules";
import { CareGuide, CareWeekReport, CareCalendarLegend } from "@/components/CareManagerHelp";

function pct(value) {
  return toFaDigits(Number(value || 0).toFixed(1));
}

function fa(value) {
  return toFaDigits(value ?? "—");
}

function defaultShift() {
  return tehranNow().hour < 12 ? "morning" : "afternoon";
}

function districtTone(district, rules) {
  const percent = Number(district?.percent) || 0;
  const warnAt = Number(rules?.districtWarningPercent) || 0;
  const alertAt = Number(rules?.districtAlertPercent) || 0;
  if ((alertAt > 0 && percent >= alertAt) || district?.alert) return "alert";
  if ((warnAt > 0 && percent >= warnAt) || district?.warning) return "warning";
  return "calm";
}

const DISTRICT_TONE = {
  calm: { box: "border-emerald-300 bg-emerald-50", title: "text-emerald-950", label: "زیر درصد هشدار" },
  warning: { box: "border-amber-400 bg-amber-50", title: "text-amber-950", label: "منطقه مشمول تعطیلی (فاقد تایید استان)" },
  alert: { box: "border-red-500 bg-red-50", title: "text-red-950", label: "اخطار" },
};

function levelBadge(item, scope = "class", schoolWarning = false) {
  const confirmed = item?.decision?.action === "confirm";
  const rejected = item?.decision?.action === "reject";
  if (scope === "school") {
    if (confirmed) return { text: "مدرسه تعطیل (تایید منطقه)", className: "bg-teal-100 text-teal-800" };
    if (rejected) return { text: "تعطیلی مدرسه رد شد", className: "bg-slate-100 text-slate-600" };
    if (item?.warning) return { text: "مدرسه مشمول تعطیلی (در انتظار تایید منطقه)", className: "bg-red-100 text-red-800" };
    if (item?.alert) return { text: "اخطار مدرسه", className: "bg-amber-100 text-amber-800" };
    return { text: "مدرسه مشمول تعطیلی نیست", className: "bg-slate-100 text-slate-600" };
  }
  if (scope === "district") {
    if (confirmed) return { text: "منطقه تعطیل (تایید استان)", className: "bg-teal-100 text-teal-800" };
    if (rejected) return { text: "تعطیلی منطقه رد شد", className: "bg-slate-100 text-slate-600" };
    if (item?.warning) return { text: "منطقه مشمول تعطیلی (فاقد تایید استان)", className: "bg-red-100 text-red-800" };
    if (item?.alert) return { text: "اخطار منطقه", className: "bg-amber-100 text-amber-800" };
    return { text: "منطقه مشمول تعطیلی نیست", className: "bg-slate-100 text-slate-600" };
  }
  if (confirmed) return { text: "کلاس تعطیل (تایید منطقه)", className: "bg-teal-100 text-teal-800" };
  if (rejected) return { text: "تعطیلی کلاس رد شد", className: "bg-slate-100 text-slate-600" };
  if (item?.warning) return { text: "کلاس مشمول تعطیلی (در انتظار تایید منطقه)", className: "bg-orange-100 text-orange-800" };
  if (item?.alert) return { text: "اخطار این کلاس", className: "bg-amber-100 text-amber-800" };
  return { text: "این کلاس مشمول تعطیلی نیست", className: "bg-slate-100 text-slate-600" };
}

function Badge({ item, scope = "class", schoolWarning = false }) {
  const badge = levelBadge(item, scope, schoolWarning);
  return <span className={`rounded-full px-2 py-0.5 text-xs ${badge.className}`}>{badge.text}</span>;
}

function slotLabel(value) {
  const [day, shift] = String(value || "").split("|");
  const shiftName = shift === "afternoon" ? "عصر" : shift === "morning" ? "صبح" : shift === "both" ? "صبح و عصر" : "";
  return `${fa(formatDayTitle(day))}${shiftName ? `، نوبت ${shiftName}` : ""}`;
}

function shiftName(shift) {
  return shift === "afternoon" ? "عصر" : shift === "morning" ? "صبح" : "";
}

function ClosureNotice({ form, rows, shift }) {
  const schoolApproved = form.school?.decision?.action === "confirm";
  const classApproved = (rows || []).filter((row) => row.decision?.action === "confirm");
  const districtApproved = form.districtDecision?.action === "confirm";
  if (!schoolApproved && !classApproved.length && !districtApproved) return null;
  return (
    <div className="rounded-xl border-2 border-teal-800 bg-teal-50 p-4 space-y-2 text-teal-950">
      <div className="text-base font-bold">تایید تعطیلی ثبت شده است</div>
      {districtApproved ? <p className="font-bold">منطقه تعطیل (تایید استان): {closedText({ decision: form.districtDecision })}</p> : null}
      {schoolApproved ? <p className="font-bold">مدرسه تعطیل (تایید منطقه)، نوبت {shiftName(shift)}: {closedText(form.school)}</p> : null}
      {classApproved.map((row) => (
        <p key={`${row.grade}|${row.classTitle}|${row.major}`} className="font-bold">
          کلاس تعطیل (تایید منطقه) — {row.classTitle || "—"}، پایه {row.grade || "—"}، نوبت {shiftName(shift)}: {closedText(row)}
        </p>
      ))}
    </div>
  );
}

function closedText(item) {
  const days = item?.decision?.closedDays || [];
  if (!days.length) return "";
  return `تعطیلی: ${days.map(slotLabel).join(" | ")}`;
}

export default function CareFormsPage() {
  const [me, setMe] = useState(null);
  const [msg, setMsg] = useState("");
  const [msgType, setMsgType] = useState("error");

  useEffect(() => {
    api("/api/auth/me").then((d) => setMe(d.user)).catch((e) => {
      setMsgType("error");
      setMsg(e.message);
    });
  }, []);

  const role = me?.activeRole;
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">فرم آماری دستورالعمل موقت کنترل، پیشگیری و مراقبت</h1>
        <p className="text-sm text-slate-500 mt-1">آمار دانش‌آموزان نیازمند مراقبت به تفکیک کلاس، مدرسه و منطقه.</p>
      </div>
      <Feedback message={msg} type={msgType} />
      {role === "org_unit_manager" ? <ManagerView schools={me.schoolCodes || []} onError={(e) => { setMsgType("error"); setMsg(e.message); }} /> : null}
      {role === "district_head" ? <DistrictView onError={(e) => { setMsgType("error"); setMsg(e.message); }} /> : null}
      {role === "director_general" || role === "admin" ? <ProvinceView onError={(e) => { setMsgType("error"); setMsg(e.message); }} /> : null}
    </div>
  );
}

function ManagerView({ schools, onError }) {
  const [schoolCode, setSchoolCode] = useState(schools[0] || "");
  const [mode, setMode] = useState("week");
  const [month, setMonth] = useState("");
  const [calendar, setCalendar] = useState(null);
  const [dayKey, setDayKey] = useState("");
  const [shift, setShift] = useState("");
  const [form, setForm] = useState(null);
  const [grade, setGrade] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState("");
  const [home, setHome] = useState(null);

  useEffect(() => { setSchoolCode(schools[0] || ""); }, [schools]);
  useEffect(() => {
    api("/api/care-forms?scope=home").then(setHome).catch(() => {});
  }, []);

  useEffect(() => {
    if (!schoolCode) return;
    const q = new URLSearchParams({ scope: "calendar", schoolCode, mode });
    if (mode === "month" && month) q.set("month", month);
    api(`/api/care-forms?${q}`).then((d) => {
      setCalendar(d);
      if (mode === "month" && d.dayKeys?.[0]) setMonth(d.dayKeys[0].slice(0, 7));
    }).catch(onError);
  }, [schoolCode, mode, month, onError]);

  useEffect(() => {
    if (!schoolCode || !dayKey || !shift) return;
    api(`/api/care-forms?schoolCode=${schoolCode}&day=${dayKey}&shift=${shift}`)
      .then((d) => {
        setForm(d);
        const grades = [...new Set((d.rows || []).map((row) => row.grade || "بدون پایه"))];
        setGrade((current) => grades.includes(current) ? current : grades[0] || "");
      })
      .catch(onError);
  }, [schoolCode, dayKey, shift, onError]);

  const rows = useMemo(() => (form?.rows || []).map((row) => ({ ...row, ...(form.rules ? evaluateClass(row, form.rules) : {}) })), [form]);
  const schoolStats = useMemo(() => (form?.rules ? { ...evaluateSchool(rows, form.rules), decision: form.school?.decision } : form?.school), [form, rows]);
  const grades = useMemo(() => [...new Set(rows.map((row) => row.grade || "بدون پایه"))], [rows]);
  const visible = showAll ? rows : rows.filter((row) => (row.grade || "بدون پایه") === grade);
  const schoolEligible = Boolean(schoolStats?.warning);

  async function save() {
    setBusy(true);
    try {
      const saved = await api("/api/care-forms", {
        method: "POST",
        body: { schoolCode, dayKey, shift, rows: form.rows },
      });
      setForm(saved);
    } catch (e) { onError(e); }
    finally { setBusy(false); }
  }

  const units = calendar?.units?.length ? calendar.units : schools.map((code) => ({ schoolCode: code, schoolName: "" }));
  const currentUnit = units.find((unit) => unit.schoolCode === schoolCode);
  const unitLabel = currentUnit?.schoolName ? `${currentUnit.schoolName} (${fa(currentUnit.schoolCode)})` : fa(schoolCode);
  const classWarnings = rows.filter((row) => row.warning).length;

  if (!schools.length) return <div className="card p-4 text-sm">کد واحد سازمانی برای این مدیر ثبت نشده است.</div>;

  return (
    <div className="space-y-4">
      <div className="card p-4 space-y-2">
        <div className="text-sm font-medium">واحد سازمانی: {unitLabel}</div>
        {schools.length > 1 ? (
          <label className="text-sm block max-w-lg">انتخاب واحد
            <select className="input mt-1" value={schoolCode} onChange={(e) => { setSchoolCode(e.target.value); setForm(null); setDayKey(""); }}>
              {units.map((unit) => (
                <option key={unit.schoolCode} value={unit.schoolCode}>
                  {unit.schoolName ? `${unit.schoolName} (${unit.schoolCode})` : unit.schoolCode}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      <div className="card p-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          <button type="button" className={help === "guide" ? "btn-primary" : "btn-outline"} onClick={() => setHelp(help === "guide" ? "" : "guide")}>راهنما</button>
          <button type="button" className={help === "report" ? "btn-primary" : "btn-outline"} onClick={() => setHelp(help === "report" ? "" : "report")}>گزارش</button>
        </div>
        {help === "guide" ? <CareGuide morningDeadline={calendar?.rules?.morningDeadline || home?.rules?.morningDeadline} afternoonDeadline={calendar?.rules?.afternoonDeadline || home?.rules?.afternoonDeadline} /> : null}
        {help === "report" ? <CareWeekReport week={home?.week || []} /> : null}
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          ثبت و ویرایش فقط برای امروز و تا پایان مهلت همان نوبت ممکن است.
          نوبت صبح تا ساعت {fa(calendar?.rules?.morningDeadline || "10:00")} و نوبت عصر تا ساعت {fa(calendar?.rules?.afternoonDeadline || "14:00")}.
          {calendar?.openDay ? " روز قابل ثبت در تقویم پررنگ شده است." : " مهلت ثبت امروز به پایان رسیده است."}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-medium">{mode === "month" && month ? fa(monthLabel(Number(month.slice(0, 4)), Number(month.slice(5)))) : "هفته جاری"}</div>
          <div className="flex gap-2">
            <button type="button" className={mode === "week" ? "btn-primary" : "btn-outline"} onClick={() => setMode("week")}>هفته جاری</button>
            <button type="button" className={mode === "month" ? "btn-primary" : "btn-outline"} onClick={() => setMode("month")}>کل ماه</button>
            {mode === "month" ? (
              <>
                <button type="button" className="btn-outline" onClick={() => setMonth(shiftMonth(month, -1))}>ماه قبل</button>
                <button type="button" className="btn-outline" onClick={() => setMonth(shiftMonth(month, 1))}>ماه بعد</button>
              </>
            ) : null}
          </div>
        </div>
        <div className="grid grid-cols-7 gap-2 text-center text-xs text-slate-500">
          {weekdayLabels().map((label) => <div key={label} className="font-medium">{label}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-2">
          {mode === "month" ? Array.from({ length: weekdayIndex(calendar?.dayKeys?.[0] || "") }, (_, i) => <div key={`b${i}`} />) : null}
          {(calendar?.dayKeys || []).map((key) => {
            const mark = calendar?.marks?.[key] || {};
            const active = key === dayKey;
            const open = key === calendar?.openDay;
            return (
              <button key={key} type="button" onClick={() => { setDayKey(key); setShift(defaultShift()); setForm(null); }} className={`rounded-xl border p-2 text-sm ${open ? "border-teal-700 bg-teal-50 font-bold" : "border-slate-200 font-normal text-slate-500"} ${active ? "ring-2 ring-teal-600" : ""}`}>
                <div className="text-[11px] leading-4">{weekdayName(key)}</div>
                <div>{fa(key.slice(8))}</div>
                {open ? <div className="text-[10px] text-teal-800">قابل ثبت</div> : null}
                <div className="mt-1 flex justify-center gap-1">
                  {mark.saved ? <span className="h-1.5 w-1.5 rounded-full bg-teal-600" /> : null}
                  {mark.warning ? <span className="h-1.5 w-1.5 rounded-full bg-red-500" /> : null}
                  {mark.confirmed ? <span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> : null}
                </div>
              </button>
            );
          })}
        </div>
        <CareCalendarLegend />
      </div>
      {dayKey ? (
        <div className="card p-4 space-y-3">
          <div className="font-medium">{fa(formatDayTitle(dayKey))}</div>
          {dayKey !== calendar?.openDay ? (
            <p className="text-sm text-amber-800">این روز قابل ثبت نیست. مدیر فقط در روز جاری و تا ساعت مهلت هر نوبت می‌تواند اطلاعات را ثبت یا ویرایش کند.</p>
          ) : null}
          <div className="rounded-xl border border-amber-400 bg-amber-50 p-3 text-sm font-medium text-amber-950">
            نوبت انتخاب‌شده: {shift === "afternoon" ? "عصر" : "صبح"}. قبل از ساعت ۱۲ نوبت صبح و از ساعت ۱۲ به بعد نوبت عصر پیشنهاد می‌شود. پیش از ثبت، نوبت را بررسی کنید.
          </div>
          <div className="flex gap-2">
            {CARE_SHIFTS.map((item) => (
              <button key={item.id} type="button" className={shift === item.id ? "btn-primary" : "btn-outline"} onClick={() => setShift(item.id)}>{item.label}</button>
            ))}
          </div>
          {form?.rows ? (
            <>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span>{form.profile?.schoolName || currentUnit?.schoolName} ({fa(form.profile?.schoolCode || schoolCode)})</span>
                <span className="text-slate-500">{fa(schoolStats?.care)} از {fa(schoolStats?.total)} دانش‌آموز، {pct(schoolStats?.percent)}٪</span>
              </div>
              <p className={`text-sm font-medium ${schoolEligible ? "text-red-700" : "text-slate-600"}`}>
                {schoolStats?.decision?.action === "confirm"
                  ? "مدرسه تعطیل (تایید منطقه)."
                  : schoolEligible
                  ? "مدرسه مشمول تعطیلی (در انتظار تایید منطقه)."
                  : classWarnings
                    ? `مدرسه مشمول تعطیلی نیست. ${fa(classWarnings)} کلاس مشمول تعطیلی (در انتظار تایید منطقه) است.`
                    : "مدرسه مشمول تعطیلی نیست."}
              </p>
              {form.lockReason ? <p className="text-sm text-amber-700">{form.lockReason}</p> : null}
              <ClosureNotice form={form} rows={rows} shift={shift} />
              <div className="flex flex-wrap gap-2">
                <button type="button" className={showAll ? "btn-primary" : "btn-outline"} onClick={() => setShowAll(true)}>همه کلاس‌ها</button>
                {grades.map((item) => (
                  <button key={item} type="button" className={!showAll && grade === item ? "btn-primary" : "btn-outline"} onClick={() => { setShowAll(false); setGrade(item); }}>{item}</button>
                ))}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-right text-slate-500">
                      {showAll ? <th className="p-2">پایه</th> : null}
                      <th className="p-2">عنوان کلاس</th>
                      <th className="p-2">دختر</th>
                      <th className="p-2">پسر</th>
                      <th className="p-2">دانش‌آموز نیازمند مراقبت</th>
                      <th className="p-2">وضعیت</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((row) => (
                      <tr key={`${row.grade}|${row.classTitle}|${row.major}`} className="border-t">
                        {showAll ? <td className="p-2">{row.grade || "—"}</td> : null}
                        <td className="p-2">{row.classTitle || "—"}{row.major ? ` / ${row.major}` : ""}</td>
                        <td className="p-2">{fa(row.girlCount)}</td>
                        <td className="p-2">{fa(row.boyCount)}</td>
                        <td className="p-2">
                          <input className="input w-24" type="number" min="0" max={Number(row.girlCount || 0) + Number(row.boyCount || 0)} disabled={!form.editable} value={row.careCount} onChange={(e) => {
                            const total = Number(row.girlCount || 0) + Number(row.boyCount || 0);
                            const raw = String(e.target.value || "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
                            const careCount = raw.trim() === "" ? "" : String(Math.min(total, Math.max(0, Math.floor(Number(raw) || 0))));
                            setForm({ ...form, rows: form.rows.map((item) => (item.grade === row.grade && item.classTitle === row.classTitle && item.major === row.major) ? { ...item, careCount } : item) });
                          }} />
                        </td>
                        <td className={`p-2 ${row.decision?.action === "confirm" ? "font-bold text-teal-900" : ""}`}><Badge item={row} schoolWarning={schoolEligible} />{closedText(row) ? <div className="mt-1">{closedText(row)}</div> : null}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button type="button" className="btn-primary" disabled={!form.editable || busy} onClick={save}>{busy ? "در حال ذخیره..." : "ثبت فرم"}</button>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function shiftMonth(month, delta) {
  const [jy, jm] = String(month || "").split("-").map(Number);
  if (!jy || !jm) return month;
  let nextM = jm + delta;
  let nextY = jy;
  if (nextM > 12) { nextM = 1; nextY += 1; }
  if (nextM < 1) { nextM = 12; nextY -= 1; }
  return `${nextY}-${String(nextM).padStart(2, "0")}`;
}

function schoolSurface(school) {
  if (school.decision?.action === "confirm") return "border-teal-600 bg-teal-50";
  if (school.warning) return "border-red-400 bg-red-50";
  if (school.alert) return "border-amber-400 bg-amber-50";
  return "border-slate-200 bg-white";
}

function SchoolDetail({ school, selected, setSelected, allowClass }) {
  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-slate-200 bg-white p-3 text-sm">
        {(school.managers || []).length ? (school.managers || []).map((manager) => (
          <div key={`${manager.mobile}|${manager.fullName}`} className="flex flex-wrap gap-x-4 gap-y-1">
            <span>نام: {manager.firstName || manager.fullName || "—"}</span>
            <span>نام خانوادگی: {manager.lastName || "—"}</span>
            <span dir="ltr">شماره همراه: {manager.mobile || "—"}</span>
          </div>
        )) : <span className="text-slate-500">مدیر مدرسه برای این واحد ثبت نشده است.</span>}
      </div>
      {school.shifts.map((item) => (
        <div key={item.shift} className="space-y-2">
          <div className="text-sm flex flex-wrap items-center gap-2">
            <span>{item.shift === "afternoon" ? "عصر" : "صبح"}</span>
            <Badge item={item.school} scope="school" />
            {allowClass && (item.school.warning || item.school.decision?.action === "confirm") ? (
              <label className="text-xs flex items-center gap-1">
                <input type="checkbox" checked={selected.includes(selSchool(item.shift, school.schoolCode))} onChange={() => setSelected(toggle(selected, selSchool(item.shift, school.schoolCode)))} />
                تایید مدرسه
              </label>
            ) : null}
            {closedText(item.school) ? <span className="text-xs text-slate-500">{closedText(item.school)}</span> : null}
          </div>
          {gradesOf(item.rows).map(([grade, rows]) => (
            <div key={grade} className="space-y-1">
              <div className="text-sm font-medium">پایه {grade}</div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <tbody>
                    {rows.map((row) => (
                      <tr key={`${item.shift}|${row.grade}|${row.classTitle}|${row.major}`} className="border-t">
                        <td className="p-2">{allowClass && (row.warning || row.decision?.action === "confirm") ? <input type="checkbox" checked={selected.includes(selClass(item.shift, school.schoolCode, row))} onChange={() => setSelected(toggle(selected, selClass(item.shift, school.schoolCode, row)))} /> : null}</td>
                        <td className="p-2">{row.classTitle || "—"}{row.major ? ` / ${row.major}` : ""}</td>
                        <td className="p-2">{fa(row.care)} از {fa(row.total)} ({pct(row.percent)}٪)</td>
                        <td className="p-2"><Badge item={row} schoolWarning={Boolean(item.school.warning)} />{closedText(row) ? <div className="text-xs text-slate-500">{closedText(row)}</div> : null}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
          {!item.rows.length ? <p className="text-xs text-slate-500">برای این نوبت کلاسی ثبت نشده است.</p> : null}
        </div>
      ))}
      {!school.shifts.length ? <p className="text-sm text-slate-500">فرم این روز برای این واحد سازمانی ثبت نشده است.</p> : null}
    </div>
  );
}

function schoolLevelSet(school) {
  const found = new Set();
  for (const shift of school.shifts || []) {
    for (const row of shift.rows || []) {
      const level = String(row.level || "").trim();
      if (level) found.add(level);
    }
  }
  return found;
}

function ReviewTable({ report, selected, setSelected, allowClass, showStats = true, schoolsStartClosed = false }) {
  const [schoolsOpen, setSchoolsOpen] = useState(!schoolsStartClosed);
  const [openSchool, setOpenSchool] = useState("");
  const [layout, setLayout] = useState("list");
  const [schoolQuery, setSchoolQuery] = useState("");
  const [levelFilter, setLevelFilter] = useState("");
  const schools = report.schools || [];
  const levels = useMemo(() => {
    const found = new Set();
    for (const school of schools) for (const level of schoolLevelSet(school)) found.add(level);
    return [...found].sort((a, b) => a.localeCompare(b, "fa"));
  }, [schools]);
  const visibleSchools = useMemo(() => {
    const query = schoolQuery.trim();
    return schools.filter((school) => {
      if (levelFilter && !schoolLevelSet(school).has(levelFilter)) return false;
      if (!query) return true;
      return String(school.schoolName || "").includes(query) || String(school.schoolCode || "").includes(query);
    });
  }, [schools, schoolQuery, levelFilter]);
  const opened = visibleSchools.find((school) => school.schoolCode === openSchool) || null;
  function toggleSchool(code) {
    setOpenSchool(openSchool === code ? "" : code);
  }
  return (
    <div className="space-y-3">
      {showStats ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Stat label="کلاس مشمول تعطیلی (در انتظار تایید منطقه)" value={report.warningClasses} />
          <Stat label="کلاس تعطیل (تایید منطقه)" value={report.confirmedClasses} />
          <Stat label="مدرسه مشمول تعطیلی (در انتظار تایید منطقه)" value={report.warningSchools} />
          <Stat label="مدرسه تعطیل (تایید منطقه)" value={report.confirmedSchools} />
          <Stat label="دانش‌آموز نیازمند مراقبت" value={report.district?.care} />
          <Stat label="درصد از کل دانش‌آموزان" value={`${pct(report.district?.percent)}٪`} />
        </div>
      ) : null}
      <div className="rounded-2xl border-2 border-slate-300 bg-slate-50 p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" className="text-sm font-bold" onClick={() => schoolsStartClosed && setSchoolsOpen((value) => !value)}>
            مدارس ({fa(visibleSchools.length)}{visibleSchools.length !== schools.length ? ` از ${fa(schools.length)}` : ""}){schoolsStartClosed ? (schoolsOpen ? " — بستن" : " — نمایش") : ""}
          </button>
          <div className="flex items-center gap-1 rounded-lg bg-white p-1">
            {[{ id: "list", title: "لیست" }, { id: "grid", title: "گرید" }, { id: "tile", title: "کاشی" }].map((item) => (
              <button key={item.id} type="button" title={item.title} onClick={() => { setLayout(item.id); setSchoolsOpen(true); }} className={`rounded-md px-2 py-1 text-xs ${layout === item.id ? "bg-[#0f3d5f] text-white" : "text-slate-600"}`}>{item.title}</button>
            ))}
          </div>
        </div>
        {(!schoolsStartClosed || schoolsOpen) ? (
          <>
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-[11px] text-slate-500">جستجو
                <input className="input mt-1 !w-44 !px-2 !py-1 text-xs" placeholder="نام یا کد مدرسه" value={schoolQuery} onChange={(e) => setSchoolQuery(e.target.value)} />
              </label>
              <label className="text-[11px] text-slate-500">دوره تحصیلی
                <select className="input mt-1 !w-48 !px-2 !py-1 text-xs" value={levelFilter} onChange={(e) => setLevelFilter(e.target.value)}>
                  <option value="">همه دوره‌ها</option>
                  {levels.map((level) => <option key={level} value={level}>{level}</option>)}
                </select>
              </label>
            </div>
            <div className={layout === "grid" ? "grid md:grid-cols-2 gap-3" : layout === "tile" ? "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2" : "space-y-3"}>
              {visibleSchools.map((school) => {
                const active = openSchool === school.schoolCode;
                const expanded = layout !== "tile" && active;
                if (layout === "tile") {
                  return (
                    <button key={school.schoolCode} type="button" onClick={() => toggleSchool(school.schoolCode)} className={`rounded-xl border-2 p-2 text-right ${schoolSurface(school)} ${active ? "ring-2 ring-slate-700" : ""}`}>
                      <div className="truncate text-xs font-bold">{school.schoolName || fa(school.schoolCode)}</div>
                      <div className="mt-1 text-sm font-bold">{pct(school.percent)}٪</div>
                      <div className="mt-1 text-[11px] text-slate-600">{fa(school.care)} از {fa(school.total)}</div>
                    </button>
                  );
                }
                return (
                  <div key={school.schoolCode} className={`rounded-xl border-2 p-3 space-y-3 ${schoolSurface(school)}`}>
                    <button type="button" className="w-full space-y-2 text-right" onClick={() => toggleSchool(school.schoolCode)}>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="font-medium">{school.schoolName ? `${school.schoolName} (${fa(school.schoolCode)})` : fa(school.schoolCode)}</div>
                        <Badge item={school} scope="school" />
                        <span className="text-xs text-slate-500">{fa(school.care)} از {fa(school.total)}، {pct(school.percent)}٪</span>
                        <span className="text-xs text-slate-400">{expanded ? "بستن" : "جزئیات"}</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-white/80" dir="ltr">
                        <div className={`h-full ${school.decision?.action === "confirm" ? "bg-teal-600" : school.warning ? "bg-red-500" : "bg-emerald-500"}`} style={{ width: `${Math.min(100, Number(school.percent) || 0)}%` }} />
                      </div>
                    </button>
                    {expanded ? <SchoolDetail school={school} selected={selected} setSelected={setSelected} allowClass={allowClass} /> : null}
                  </div>
                );
              })}
            </div>
            {!visibleSchools.length ? <p className="text-sm text-slate-500">مدرسه‌ای با این جستجو پیدا نشد.</p> : null}
            {layout === "tile" && opened ? (
              <div className={`rounded-xl border-2 p-3 space-y-3 ${schoolSurface(opened)}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-medium">{opened.schoolName ? `${opened.schoolName} (${fa(opened.schoolCode)})` : fa(opened.schoolCode)}</div>
                  <button type="button" className="btn-outline" onClick={() => setOpenSchool("")}>بستن</button>
                </div>
                <SchoolDetail school={opened} selected={selected} setSelected={setSelected} allowClass={allowClass} />
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  );
}

function gradesOf(rows) {
  const map = new Map();
  for (const row of rows || []) {
    const grade = row.grade || "بدون پایه";
    if (!map.has(grade)) map.set(grade, []);
    map.get(grade).push(row);
  }
  return [...map.entries()];
}

function ClosureCalendar({ anchorDay, slots, onChange }) {
  const [month, setMonth] = useState("");
  useEffect(() => {
    if (anchorDay) setMonth(anchorDay.slice(0, 7));
  }, [anchorDay]);
  const [jy, jm] = String(month || "").split("-").map(Number);
  const dayKeys = jy && jm ? monthDayKeys(jy, jm) : [];
  function chosen(dayKey) {
    return slots.find((slot) => slot.dayKey === dayKey);
  }
  function toggle(dayKey) {
    if (!anchorDay || dayKey < anchorDay) return;
    if (chosen(dayKey)) onChange(slots.filter((slot) => slot.dayKey !== dayKey));
    else onChange([...slots, { dayKey, shift: "morning" }].sort((a, b) => a.dayKey.localeCompare(b.dayKey)));
  }
  function setShift(dayKey, shift) {
    onChange(slots.map((slot) => (slot.dayKey === dayKey ? { ...slot, shift } : slot)));
  }
  return (
    <div className="space-y-3">
      <div className="text-sm font-medium">روز و نوبت تعطیلی</div>
      <p className="text-xs text-slate-500">از روز آمار به بعد، یک یا چند روز را انتخاب کنید و برای هر روز نوبت تعطیلی را جدا مشخص کنید.</p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm">{jy && jm ? fa(monthLabel(jy, jm)) : ""}</div>
        <div className="flex gap-2">
          <button type="button" className="btn-outline" onClick={() => setMonth(shiftMonth(month, -1))}>ماه قبل</button>
          <button type="button" className="btn-outline" onClick={() => setMonth(shiftMonth(month, 1))}>ماه بعد</button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-2 text-center text-xs text-slate-500">
        {weekdayLabels().map((label) => <div key={label}>{label}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: weekdayIndex(dayKeys[0] || "") }, (_, i) => <div key={`b${i}`} />)}
        {dayKeys.map((key) => {
          const active = Boolean(chosen(key));
          const locked = anchorDay && key < anchorDay;
          return (
            <button key={key} type="button" disabled={locked} onClick={() => toggle(key)} className={`rounded-xl border p-2 text-sm ${active ? "border-teal-700 bg-teal-50 font-bold" : "border-slate-200"} ${locked ? "text-slate-300" : ""}`}>
              <div className="text-[11px] leading-4">{weekdayName(key)}</div>
              <div>{fa(key.slice(8))}</div>
            </button>
          );
        })}
      </div>
      {slots.length ? (
        <div className="space-y-2">
          {slots.map((slot) => (
            <div key={slot.dayKey} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="min-w-36">{fa(formatDayTitle(slot.dayKey))}</span>
              {[{ id: "morning", label: "صبح" }, { id: "afternoon", label: "عصر" }, { id: "both", label: "صبح و عصر" }].map((item) => (
                <button key={item.id} type="button" className={slot.shift === item.id ? "btn-primary" : "btn-outline"} onClick={() => setShift(slot.dayKey, item.id)}>{item.label}</button>
              ))}
            </div>
          ))}
        </div>
      ) : <p className="text-sm text-amber-800">هنوز روز و نوبتی برای تعطیلی انتخاب نشده است.</p>}
    </div>
  );
}

function limitText(measure, count, percent) {
  if (measure === "count") return `${fa(count)} نفر`;
  if (measure === "both") return `${fa(count)} نفر یا ${fa(percent)}٪`;
  return `${fa(percent)}٪`;
}

function ThresholdGuide({ rules }) {
  const rows = [
    ["کلاس", "class"],
    ["مدرسه", "school"],
    ["منطقه", "district"],
  ];
  return (
    <div className="flex flex-wrap gap-1.5 text-[11px]">
      {rows.map(([title, key]) => (
        <span key={key} className="rounded-lg border border-slate-200 bg-white px-2 py-1">
          <b>{title}:</b> مشمول تعطیلی از {limitText(rules?.[`${key}Measure`], rules?.[`${key}WarningCount`], rules?.[`${key}WarningPercent`])}
          {" · "}اخطار از {fa(rules?.[`${key}AlertPercent`])}٪
        </span>
      ))}
    </div>
  );
}

function pairWidth(value, sibling) {
  const part = Number(value || 0);
  const total = part + Number(sibling || 0);
  if (!total) return 8;
  if (!part) return 0;
  return Math.max(8, (part / total) * 100);
}

function DistrictGraphic({ item, rules }) {
  const tone = DISTRICT_TONE[districtTone(item.district, rules)];
  const percent = Math.min(100, Number(item.district.percent) || 0);
  const warnAt = Math.min(100, Number(rules?.districtWarningPercent) || 0);
  const alertAt = Math.min(100, Number(rules?.districtAlertPercent) || 0);
  const meters = [
    { label: "کلاس مشمول تعطیلی (در انتظار تایید منطقه)", value: item.warningClasses, width: pairWidth(item.warningClasses, item.confirmedClasses), bar: "bg-red-500" },
    { label: "کلاس تعطیل (تایید منطقه)", value: item.confirmedClasses, width: pairWidth(item.confirmedClasses, item.warningClasses), bar: "bg-teal-600" },
    { label: "مدرسه مشمول تعطیلی (در انتظار تایید منطقه)", value: item.warningSchools, width: pairWidth(item.warningSchools, item.confirmedSchools), bar: "bg-orange-500" },
    { label: "مدرسه تعطیل (تایید منطقه)", value: item.confirmedSchools, width: pairWidth(item.confirmedSchools, item.warningSchools), bar: "bg-teal-600" },
  ];
  return (
    <div className="grid gap-3 lg:grid-cols-[220px_1fr]">
      <div className={`rounded-2xl border-2 p-3 ${tone.box}`}>
        <div className={`text-3xl font-bold ${tone.title}`}>{pct(item.district.percent)}٪</div>
        <div className="mt-1 text-xs">{fa(item.district.care)} دانش‌آموز نیازمند مراقبت از {fa(item.district.total)}</div>
        <div className="relative mt-3 h-3 overflow-hidden rounded-full bg-white/80" dir="ltr">
          <div className={`h-full ${tone.box.includes("red") ? "bg-red-600" : tone.box.includes("amber") ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${percent}%` }} />
          {warnAt ? <span className="absolute top-0 h-full w-0.5 bg-amber-700" style={{ left: `${warnAt}%` }} /> : null}
          {alertAt ? <span className="absolute top-0 h-full w-0.5 bg-red-800" style={{ left: `${alertAt}%` }} /> : null}
        </div>
        <div className={`mt-2 text-xs font-medium ${tone.title}`}>{tone.label}</div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {meters.map((meter) => (
          <div key={meter.label} className="rounded-xl border border-slate-200 bg-white/80 p-2">
            <div className="text-xs text-slate-500">{meter.label}</div>
            <div className="text-xl font-bold">{fa(meter.value)}</div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200" dir="ltr">
              <div className={`h-full ${meter.bar}`} style={{ width: `${meter.width}%` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return <div className="card p-3"><div className="text-xs text-slate-500">{label}</div><div className="text-xl font-bold">{fa(value)}</div></div>;
}

function toggle(list, key) {
  return list.includes(key) ? list.filter((item) => item !== key) : [...list, key];
}
function selSchool(shift, schoolCode) { return `school|${shift}|${schoolCode}`; }
function selClass(shift, schoolCode, row) { return `class|${shift}|${schoolCode}|${row.grade}|${row.classTitle}|${row.major || ""}`; }

function selectedShifts(slots) {
  const allowed = new Set();
  for (const slot of slots || []) {
    if (slot.shift === "both" || slot.shift === "morning") allowed.add("morning");
    if (slot.shift === "both" || slot.shift === "afternoon") allowed.add("afternoon");
  }
  return allowed;
}

function eligibleClasses(report, slots) {
  const allowed = selectedShifts(slots);
  const items = [];
  for (const school of report.schools || []) {
    for (const shift of school.shifts || []) {
      if (!allowed.has(shift.shift)) continue;
      for (const row of shift.rows || []) {
        if (!row.warning || row.decision?.action === "confirm") continue;
        items.push({ scope: "class", shift: shift.shift, schoolCode: school.schoolCode, grade: row.grade || "", classTitle: row.classTitle || "", major: row.major || "", districtCode: report.districtCode });
      }
    }
  }
  return items;
}

function eligibleSchools(report, slots) {
  const allowed = selectedShifts(slots);
  const items = [];
  for (const school of report.schools || []) {
    for (const shift of school.shifts || []) {
      if (!allowed.has(shift.shift) || !shift.school.warning || shift.school.decision?.action === "confirm") continue;
      items.push({ scope: "school", shift: shift.shift, schoolCode: school.schoolCode, districtCode: report.districtCode });
    }
  }
  return items;
}

function confirmedClasses(report, slots) {
  const allowed = selectedShifts(slots);
  const items = [];
  for (const school of report.schools || []) {
    for (const shift of school.shifts || []) {
      if (!allowed.has(shift.shift)) continue;
      for (const row of shift.rows || []) {
        if (row.decision?.action !== "confirm") continue;
        items.push({ scope: "class", shift: shift.shift, schoolCode: school.schoolCode, grade: row.grade || "", classTitle: row.classTitle || "", major: row.major || "", districtCode: report.districtCode });
      }
    }
  }
  return items;
}

function confirmedSchools(report, slots) {
  const allowed = selectedShifts(slots);
  const items = [];
  for (const school of report.schools || []) {
    for (const shift of school.shifts || []) {
      if (!allowed.has(shift.shift) || shift.school.decision?.action !== "confirm") continue;
      items.push({ scope: "school", shift: shift.shift, schoolCode: school.schoolCode, districtCode: report.districtCode });
    }
  }
  return items;
}

function DistrictView({ onError }) {
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const [dayKey, setDayKey] = useState("");
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState([]);
  const [slots, setSlots] = useState([]);
  const [busy, setBusy] = useState(false);

  function load(day) {
    const target = day || savedCareDay();
    const q = target ? `?scope=district&day=${target}` : "?scope=district";
    api(`/api/care-forms${q}`).then((d) => {
      rememberCareDay(d.report.dayKey);
      setData(d);
      setDayKey(d.report.dayKey);
      setSelected([]);
    }).catch((e) => onErrorRef.current(e));
  }
  useEffect(() => { load(savedCareDay()); }, []);

  async function act(action, items) {
    setBusy(true);
    try {
      let list = items || selected.map((key) => {
        const [scope, shift, schoolCode, grade, classTitle, major] = key.split("|");
        return { scope, shift, schoolCode, grade, classTitle, major, districtCode: data.report.districtCode };
      });
      if (action === "confirm" || action === "cancel") {
        const allowed = selectedShifts(slots);
        list = list.filter((item) => item.scope === "district" || allowed.has(item.shift));
        if (!list.length) throw new Error(action === "cancel" ? "برای نوبت انتخاب‌شده در تقویم، تاییدی برای لغو نمانده است." : "برای نوبت انتخاب‌شده در تقویم، مورد مشمولی برای تایید نمانده است.");
      }
      const res = await api("/api/care-forms/decisions", { method: "POST", body: { dayKey, action, closedDays: slots, items: list } });
      setData((prev) => ({ ...prev, report: res.report }));
      setSelected([]);
    } catch (e) { onError(e); }
    finally { setBusy(false); }
  }

  if (!data?.report) return null;
  const report = data.report;
  const districtConfirmed = report.district.decision?.action === "confirm";
  return (
    <div className="space-y-4">
      <DayNav dayKey={dayKey} onChange={load} />
      <SummaryBlock title="خلاصه منطقه" report={report} care={report.district.care} total={report.district.total} regionWaiting={report.district.warning && !districtConfirmed ? 1 : 0} regionDone={districtConfirmed ? 1 : 0} dayKey={dayKey} />
      <div className={`card p-4 space-y-3 border-2 ${DISTRICT_TONE[districtTone(report.district, data.rules)].box}`}>
        <ThresholdGuide rules={data.rules} />
        <DistrictGraphic item={report} rules={data.rules} />
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge item={report.district} scope="district" />
          {report.district.decision?.action === "confirm" ? <span className="text-teal-800">منطقه تعطیل (تایید استان).</span> : report.district.warning ? <span className="text-red-700">منطقه مشمول تعطیلی (فاقد تایید استان).</span> : null}
          {report.district.decision?.action === "request" ? <span className="text-amber-800">درخواست تعطیلی منطقه برای مدیر کل ثبت شده است.</span> : null}
          {closedText(report.district) ? <span>{closedText(report.district)}</span> : null}
        </div>
        <ClosureCalendar anchorDay={dayKey} slots={slots} onChange={setSlots} />
        <p className="text-xs text-slate-500">تایید و لغو فقط نوبت‌هایی را شامل می‌شود که در تقویم انتخاب شده‌اند: صبح، عصر، یا صبح و عصر.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary" disabled={busy || !selected.length || !slots.length} onClick={() => act("confirm")}>تایید موارد انتخاب‌شده</button>
          <button type="button" className="btn-outline" disabled={busy || !eligibleClasses(report, slots).length} onClick={() => act("confirm", eligibleClasses(report, slots))}>تایید همه کلاس‌های مشمول</button>
          <button type="button" className="btn-outline" disabled={busy || !eligibleSchools(report, slots).length} onClick={() => act("confirm", eligibleSchools(report, slots))}>تایید همه مدارس مشمول</button>
          {report.district.warning ? <button type="button" className="btn-gold" disabled={busy || !slots.length} onClick={() => act("request", [{ scope: "district", districtCode: report.districtCode }])}>درخواست تعطیلی منطقه</button> : null}
          <button type="button" className="btn-outline" disabled={busy || !selected.length || !slots.length} onClick={() => act("cancel")}>لغو تایید موارد انتخاب‌شده</button>
          <button type="button" className="btn-outline" disabled={busy || !confirmedClasses(report, slots).length} onClick={() => act("cancel", confirmedClasses(report, slots))}>لغو تایید همه کلاس‌ها</button>
          <button type="button" className="btn-outline" disabled={busy || !confirmedSchools(report, slots).length} onClick={() => act("cancel", confirmedSchools(report, slots))}>لغو تایید همه مدارس</button>
          <button type="button" className="btn-danger" disabled={busy || !selected.length} onClick={() => act("reject")}>رد</button>
        </div>
        <ReviewTable report={report} selected={selected} setSelected={setSelected} allowClass showStats={false} schoolsStartClosed />
      </div>
    </div>
  );
}

function IconBtn({ active, title, onClick, children }) {
  return (
    <button type="button" title={title} aria-label={title} onClick={onClick} className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${active ? "border-[#0f3d5f] bg-[#0f3d5f] text-white" : "border-slate-200 bg-white text-slate-600"}`}>
      {children}
    </button>
  );
}

function linePoints(values, x, y) {
  return (values || []).map((value, i) => `${x(i)},${y(value)}`).join(" ");
}

function CareTrend({ focusCode = "" }) {
  const [mode, setMode] = useState("week");
  const [data, setData] = useState(null);
  const [districtId, setDistrictId] = useState("");
  useEffect(() => {
    api(`/api/care-forms?scope=trend&mode=${mode}`).then(setData).catch(() => setData(null));
  }, [mode]);
  useEffect(() => {
    if (focusCode) setDistrictId(focusCode);
  }, [focusCode]);
  const labels = data?.labels || [];
  const province = (data?.series || []).find((item) => item.id === "province");
  const districts = (data?.series || []).filter((item) => item.id !== "province");
  const picked = districts.find((item) => item.id === districtId) || null;
  const max = Math.max(1, ...(province?.values || []), ...(picked?.values || []));
  const latest = districts
    .map((item) => ({ ...item, last: Number(item.values?.[item.values.length - 1] || 0) }))
    .sort((a, b) => b.last - a.last);
  const rankMax = Math.max(1, ...latest.map((item) => item.last));
  const width = 720;
  const height = 220;
  const pad = { l: 40, r: 12, t: 14, b: 36 };
  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  function x(i) {
    if (labels.length <= 1) return pad.l + innerW / 2;
    return pad.l + (i / (labels.length - 1)) * innerW;
  }
  function y(value) {
    return pad.t + innerH - (Number(value || 0) / max) * innerH;
  }
  return (
    <div className="card p-3 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="font-bold text-sm">روند دانش‌آموز نیازمند مراقبت</div>
          <div className="text-xs text-slate-500">منحنی استان همیشه دیده می‌شود. برای مقایسه، یک منطقه را انتخاب کنید.</div>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-[11px] text-slate-500">مقایسه با منطقه
            <select className="input mt-1 !w-48 !px-2 !py-1 text-xs" value={districtId} onChange={(e) => setDistrictId(e.target.value)}>
              <option value="">فقط استان</option>
              {districts.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <div className="flex gap-1">
            <button type="button" className={mode === "week" ? "btn-primary" : "btn-outline"} onClick={() => setMode("week")}>هفتگی</button>
            <button type="button" className={mode === "month" ? "btn-primary" : "btn-outline"} onClick={() => setMode("month")}>ماهانه</button>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-3 text-[11px] text-slate-600">
        <span className="inline-flex items-center gap-1"><span className="h-1.5 w-5 rounded bg-[#0f3d5f]" /> استان</span>
        {picked ? <span className="inline-flex items-center gap-1"><span className="h-1.5 w-5 rounded bg-amber-500" /> {picked.name}</span> : null}
      </div>
      {labels.length ? (
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-52">
          {[0, 0.5, 1].map((step) => (
            <g key={step}>
              <line x1={pad.l} x2={width - pad.r} y1={y(max * step)} y2={y(max * step)} stroke="#e2e8f0" />
              <text x={pad.l - 6} y={y(max * step) + 4} textAnchor="end" fontSize="10" fill="#64748b">{fa(Math.round(max * step))}</text>
            </g>
          ))}
          {province ? <polyline points={linePoints(province.values, x, y)} fill="none" stroke="#0f3d5f" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" /> : null}
          {picked ? <polyline points={linePoints(picked.values, x, y)} fill="none" stroke="#d97706" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" /> : null}
          {labels.map((label, i) => (
            <text key={`${label}-${i}`} x={x(i)} y={height - 8} textAnchor="middle" fontSize="10" fill="#64748b">{fa(label)}</text>
          ))}
        </svg>
      ) : <p className="text-sm text-slate-500">برای این بازه فرمی ثبت نشده است.</p>}
      <div>
        <div className="mb-1 text-xs font-medium text-slate-500">رتبه مناطق در آخرین {mode === "month" ? "ماه" : "هفته"}</div>
        <div className="max-h-52 space-y-1 overflow-auto pe-1">
          {latest.length ? latest.map((item) => (
            <button key={item.id} type="button" className="grid w-full grid-cols-[8rem_1fr_2.5rem] items-center gap-2 text-right text-[11px]" onClick={() => setDistrictId(item.id)}>
              <span className="truncate">{item.name}</span>
              <span className="h-1.5 overflow-hidden rounded-full bg-slate-100" dir="ltr">
                <span className="block h-full bg-amber-500" style={{ width: `${(item.last / rankMax) * 100}%` }} />
              </span>
              <span>{fa(item.last)}</span>
            </button>
          )) : <p className="text-xs text-slate-500">منطقه‌ای در این بازه ثبت نشده است.</p>}
        </div>
      </div>
    </div>
  );
}

const CARE_DAY_KEY = "rasad.careForms.day";

function savedCareDay() {
  try { return sessionStorage.getItem(CARE_DAY_KEY) || ""; } catch { return ""; }
}

function rememberCareDay(day) {
  try { if (day) sessionStorage.setItem(CARE_DAY_KEY, day); } catch { /* keep the chosen day in memory if storage is blocked */ }
}

function DayNav({ dayKey, onChange }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="btn-outline" onClick={() => onChange(shiftDayKey(dayKey, -1))}>روز قبل</button>
      <div className="font-medium">{fa(formatDayTitle(dayKey))}</div>
      <button type="button" className="btn-outline" onClick={() => onChange(shiftDayKey(dayKey, 1))}>روز بعد</button>
    </div>
  );
}

function summaryUnits(report) {
  return report?.districts || [report];
}

function summaryBreakdown(report, kind) {
  const waiting = [];
  const done = [];
  function push(list, item) {
    list.push(item);
  }
  for (const unit of summaryUnits(report)) {
    const districtCode = unit.districtCode || "";
    const districtName = unit.schools?.[0]?.districtName || "";
    if (kind === "district") {
      const confirmed = unit.district?.decision?.action === "confirm";
      const base = {
        title: `منطقه ${fa(districtCode)}${districtName ? `، ${districtName}` : ""}`,
        meta: `${fa(unit.district?.care)} دانش‌آموز نیازمند مراقبت، ${pct(unit.district?.percent)}٪`,
        excel: {
          "کد منطقه": districtCode,
          "نام منطقه": districtName,
          "دانش‌آموز نیازمند مراقبت": Number(unit.district?.care || 0),
          "کل دانش‌آموزان": Number(unit.district?.total || 0),
          "درصد": Number(unit.district?.percent || 0),
        },
      };
      if (report.districts) {
        if (unit.district?.warning) push(waiting, { ...base, key: `${districtCode}|wait` });
        if (confirmed) push(done, { ...base, key: `${districtCode}|done` });
      } else if (confirmed) push(done, { ...base, key: districtCode });
      else if (unit.district?.warning) push(waiting, { ...base, key: districtCode });
      continue;
    }
    for (const school of unit.schools || []) {
      const schoolTitle = school.schoolName ? `${school.schoolName} (${fa(school.schoolCode)})` : fa(school.schoolCode);
      const place = districtCode ? `منطقه ${fa(districtCode)}` : "";
      if (kind === "school") {
        const item = {
          key: `${districtCode}|${school.schoolCode}`,
          title: schoolTitle,
          meta: [place, `${fa(school.care)} از ${fa(school.total)}`].filter(Boolean).join(" · "),
          groupKey: districtCode || "—",
          groupTitle: districtCode ? `منطقه ${fa(districtCode)}${districtName ? `، ${districtName}` : ""}` : "بدون منطقه",
          excel: {
            "کد منطقه": districtCode,
            "نام منطقه": districtName,
            "کد مدرسه": school.schoolCode || "",
            "نام مدرسه": school.schoolName || "",
            "مدیر مدرسه": (school.managers || []).map((manager) => manager.fullName).filter(Boolean).join(" | "),
            "شماره همراه مدیر": (school.managers || []).map((manager) => manager.mobile).filter(Boolean).join(" | "),
            "دانش‌آموز نیازمند مراقبت": Number(school.care || 0),
            "کل دانش‌آموزان": Number(school.total || 0),
          },
        };
        if (school.warning) push(waiting, item);
        if (school.confirmedSchool) push(done, { ...item, key: `${item.key}|done` });
        continue;
      }
      for (const shift of school.shifts || []) {
        const shiftLabel = shift.shift === "afternoon" ? "عصر" : "صبح";
        for (const row of shift.rows || []) {
          const item = {
            key: `${districtCode}|${school.schoolCode}|${shift.shift}|${row.grade}|${row.classTitle}|${row.major || ""}`,
            title: `${row.classTitle || "کلاس"}، پایه ${row.grade || "—"}${row.major ? `، ${row.major}` : ""}`,
            meta: [schoolTitle, shiftLabel, place, `${fa(row.care)} از ${fa(row.total)}`].filter(Boolean).join(" · "),
            groupKey: `${districtCode}|${school.schoolCode}`,
            groupTitle: schoolTitle,
            excel: {
              "کد منطقه": districtCode,
              "نام منطقه": districtName,
              "کد مدرسه": school.schoolCode || "",
              "نام مدرسه": school.schoolName || "",
              "مدیر مدرسه": (school.managers || []).map((manager) => manager.fullName).filter(Boolean).join(" | "),
              "شماره همراه مدیر": (school.managers || []).map((manager) => manager.mobile).filter(Boolean).join(" | "),
              "نوبت": shiftLabel,
              "پایه": row.grade || "",
              "کلاس": row.classTitle || "",
              "رشته": row.major || "",
              "دانش‌آموز نیازمند مراقبت": Number(row.care || 0),
              "کل دانش‌آموزان": Number(row.total || 0),
            },
          };
          if (row.decision?.action === "confirm") push(done, item);
          else if (row.warning) push(waiting, item);
        }
      }
    }
  }
  return { waiting, done };
}

async function downloadSummaryExcel(kind, breakdown, dayKey) {
  const XLSX = await import("xlsx");
  const status = { class: ["کلاس مشمول تعطیلی", "کلاس تعطیل"], school: ["مدرسه مشمول تعطیلی", "مدرسه تعطیل"], district: ["منطقه مشمول تعطیلی", "منطقه تعطیل"] };
  const rows = [
    ...breakdown.waiting.map((item) => ({ وضعیت: status[kind][0], ...item.excel })),
    ...breakdown.done.map((item) => ({ وضعیت: status[kind][1], ...item.excel })),
  ];
  const sheet = XLSX.utils.json_to_sheet(rows.length ? rows : [{ وضعیت: "موردی نیست" }]);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "فهرست");
  XLSX.writeFile(book, `care-${kind}-${dayKey || "day"}.xlsx`);
}

function SummaryList({ title, items, tone, grouped }) {
  const [page, setPage] = useState(0);
  const [openGroup, setOpenGroup] = useState("");
  const pageSize = 10;
  const groups = useMemo(() => {
    if (!grouped) return [];
    const map = new Map();
    for (const item of items) {
      const key = item.groupKey || "—";
      if (!map.has(key)) map.set(key, { key, title: item.groupTitle || key, items: [] });
      map.get(key).items.push(item);
    }
    return [...map.values()];
  }, [grouped, items]);
  const source = grouped ? groups : items;
  const pages = Math.max(1, Math.ceil(source.length / pageSize));
  const current = Math.min(page, pages - 1);
  const slice = source.slice(current * pageSize, current * pageSize + pageSize);
  const box = tone === "done" ? "border-teal-200 bg-teal-50" : "border-red-200 bg-red-50";
  const heading = tone === "done" ? "text-teal-900" : "text-red-900";
  return (
    <div className={`rounded-xl border p-3 ${box}`}>
      <div className={`text-xs font-bold ${heading}`}>{title} ({fa(items.length)})</div>
      <div className="mt-2 space-y-2">
        {grouped ? slice.map((group) => (
          <div key={group.key} className="rounded-lg border border-white/80 bg-white/70">
            <button type="button" className="flex w-full items-center justify-between gap-2 px-2 py-1.5 text-right text-sm" onClick={() => setOpenGroup(openGroup === group.key ? "" : group.key)}>
              <span className="font-medium">{group.title}</span>
              <span className="text-xs text-slate-500">{fa(group.items.length)} {openGroup === group.key ? "— بستن" : ""}</span>
            </button>
            {openGroup === group.key ? (
              <ul className="space-y-1 border-t px-2 py-2">
                {group.items.map((item) => (
                  <li key={item.key} className="text-sm">
                    <div>{item.title}</div>
                    {item.meta ? <div className="text-xs text-slate-600">{item.meta}</div> : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        )) : slice.map((item) => (
          <div key={item.key} className="text-sm">
            <div className="font-medium">{item.title}</div>
            {item.meta ? <div className="text-xs text-slate-600">{item.meta}</div> : null}
          </div>
        ))}
        {!source.length ? <p className="text-sm text-slate-500">موردی نیست.</p> : null}
      </div>
      {pages > 1 ? (
        <div className="mt-2 flex items-center justify-between gap-2 text-xs">
          <button type="button" className="btn-outline" disabled={current === 0} onClick={() => { setPage(current - 1); setOpenGroup(""); }}>قبلی</button>
          <span>{fa(current + 1)} از {fa(pages)}</span>
          <button type="button" className="btn-outline" disabled={current >= pages - 1} onClick={() => { setPage(current + 1); setOpenGroup(""); }}>بعدی</button>
        </div>
      ) : null}
    </div>
  );
}

function SummaryPair({ title, waitingLabel, waiting, doneLabel, done, active, onClick }) {
  const total = Number(waiting || 0) + Number(done || 0);
  const waitingWidth = total ? (Number(waiting || 0) / total) * 100 : 0;
  const doneWidth = total ? (Number(done || 0) / total) * 100 : 0;
  return (
    <button type="button" onClick={onClick} className={`card w-full space-y-2 p-3 text-right ${active ? "ring-2 ring-[#0f3d5f]" : ""}`}>
      <div className="text-xs font-medium text-slate-500">{title}</div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className="text-[11px] leading-5 text-red-800">{waitingLabel}</div>
          <div className="text-2xl font-bold">{fa(waiting)}</div>
        </div>
        <div>
          <div className="text-[11px] leading-5 text-teal-800">{doneLabel}</div>
          <div className="text-2xl font-bold">{fa(done)}</div>
        </div>
      </div>
      <div className="flex h-2 overflow-hidden rounded-full bg-slate-100" dir="ltr">
        <div className="bg-red-500" style={{ width: `${waitingWidth}%` }} />
        <div className="bg-teal-600" style={{ width: `${doneWidth}%` }} />
      </div>
      <div className="text-[11px] text-slate-400">{active ? "بستن فهرست" : "نمایش فهرست"}</div>
    </button>
  );
}

const SUMMARY_LISTS = {
  class: ["کلاس‌های مشمول تعطیلی", "کلاس‌های تعطیل"],
  school: ["مدارس مشمول تعطیلی", "مدارس تعطیل"],
  district: ["مناطق مشمول تعطیلی", "مناطق تعطیل"],
};

function SummaryBlock({ title, report, care, total, regionWaiting, regionDone, dayKey }) {
  const [open, setOpen] = useState("");
  const percent = total ? (Number(care || 0) / Number(total)) * 100 : 0;
  const breakdown = open ? summaryBreakdown(report, open) : null;
  function choose(kind) { setOpen(open === kind ? "" : kind); }
  return (
    <div className="space-y-2">
      <div className="text-sm font-bold">{title}</div>
      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-3">
        <SummaryPair title="کلاس" waitingLabel="مشمول تعطیلی (در انتظار تایید منطقه)" waiting={report.warningClasses} doneLabel="تعطیل (تایید منطقه)" done={report.confirmedClasses} active={open === "class"} onClick={() => choose("class")} />
        <SummaryPair title="مدرسه" waitingLabel="مشمول تعطیلی (در انتظار تایید منطقه)" waiting={report.warningSchools} doneLabel="تعطیل (تایید منطقه)" done={report.confirmedSchools} active={open === "school"} onClick={() => choose("school")} />
        <SummaryPair title="منطقه" waitingLabel="مشمول تعطیلی (فاقد تایید استان)" waiting={regionWaiting} doneLabel="تعطیل (تایید استان)" done={regionDone} active={open === "district"} onClick={() => choose("district")} />
        <div className="card p-3 space-y-2">
          <div className="text-xs font-medium text-slate-500">دانش‌آموز</div>
          <div className="text-[11px] text-slate-500">دانش‌آموز نیازمند مراقبت</div>
          <div className="text-2xl font-bold">{fa(care)} <span className="text-sm font-medium text-slate-500">از {fa(total)}</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100" dir="ltr">
            <div className="h-full bg-[#0f3d5f]" style={{ width: `${Math.min(100, percent)}%` }} />
          </div>
          <div className="text-xs text-slate-500">{pct(percent)}٪ از کل دانش‌آموزان</div>
        </div>
      </div>
      {breakdown ? (
        <div className="space-y-2">
          <div className="flex justify-end">
            <button type="button" className="btn-outline" onClick={() => downloadSummaryExcel(open, breakdown, dayKey)}>خروجی اکسل</button>
          </div>
          <div className="grid md:grid-cols-2 gap-3">
            <SummaryList key={`${open}|wait`} title={SUMMARY_LISTS[open][0]} items={breakdown.waiting} tone="wait" grouped={open !== "district"} />
            <SummaryList key={`${open}|done`} title={SUMMARY_LISTS[open][1]} items={breakdown.done} tone="done" grouped={open !== "district"} />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ProvinceView({ onError }) {
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const [dayKey, setDayKey] = useState("");
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState([]);
  const [slots, setSlots] = useState([]);
  const [open, setOpen] = useState("");
  const [busy, setBusy] = useState(false);
  const [tileSize, setTileSize] = useState("small");
  const [sortBy, setSortBy] = useState("severity");
  const [statusFilter, setStatusFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [fullTiles, setFullTiles] = useState(false);

  function load(day) {
    const target = day || savedCareDay();
    const q = target ? `?scope=province&day=${target}` : "?scope=province";
    api(`/api/care-forms${q}`).then((d) => {
      rememberCareDay(d.report.dayKey);
      setData(d);
      setDayKey(d.report.dayKey);
      setSelected([]);
    }).catch((e) => onErrorRef.current(e));
  }
  useEffect(() => { load(savedCareDay()); }, []);

  async function act(action, items) {
    setBusy(true);
    try {
      const list = items || selected.map((code) => ({ scope: "district", districtCode: code }));
      const res = await api("/api/care-forms/decisions", { method: "POST", body: { dayKey, action, closedDays: slots, items: list, view: "province" } });
      setData((prev) => ({ ...prev, report: res.report }));
      setSelected([]);
    } catch (e) { onError(e); }
    finally { setBusy(false); }
  }

  const districts = useMemo(() => {
    const list = [...(data?.report?.districts || [])];
    const q = query.trim();
    const filtered = list.filter((item) => {
      const tone = districtTone(item.district, data?.rules);
      if (statusFilter !== "all" && tone !== statusFilter) return false;
      if (!q) return true;
      const name = item.schools?.[0]?.districtName || "";
      return String(item.districtCode).includes(q) || name.includes(q);
    });
    filtered.sort((a, b) => {
      if (sortBy === "code") return String(a.districtCode).localeCompare(String(b.districtCode), "fa", { numeric: true });
      const rank = { alert: 0, warning: 1, calm: 2 };
      const byTone = rank[districtTone(a.district, data?.rules)] - rank[districtTone(b.district, data?.rules)];
      if (byTone) return byTone;
      return Number(b.district.percent) - Number(a.district.percent);
    });
    return filtered;
  }, [data, query, sortBy, statusFilter]);

  if (!data?.report) return null;
  const report = data.report;
  const opened = districts.find((item) => item.districtCode === open) || null;
  return (
    <div className="space-y-4">
      <DayNav dayKey={dayKey} onChange={load} />
      <SummaryBlock title="خلاصه استان" report={report} care={report.care} total={report.total} regionWaiting={report.warningDistricts} regionDone={report.confirmedDistricts} dayKey={dayKey} />
      <div className={fullTiles ? "fixed inset-0 z-50 space-y-3 overflow-auto bg-slate-50 p-4" : "space-y-3"}>
        <div className="card p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-end gap-2">
            <div className="flex items-center gap-1">
              <IconBtn active={tileSize === "small"} title="کاشی کوچک" onClick={() => setTileSize("small")}>
                <svg viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor"><rect x="1" y="1" width="6" height="6" rx="1" /><rect x="9" y="1" width="6" height="6" rx="1" /><rect x="1" y="9" width="6" height="6" rx="1" /><rect x="9" y="9" width="6" height="6" rx="1" /></svg>
              </IconBtn>
              <IconBtn active={tileSize === "large"} title="کاشی بزرگ" onClick={() => setTileSize("large")}>
                <svg viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor"><rect x="1" y="1" width="14" height="6" rx="1" /><rect x="1" y="9" width="14" height="6" rx="1" /></svg>
              </IconBtn>
              <IconBtn active={fullTiles} title={fullTiles ? "خروج از تمام‌صفحه" : "تمام‌صفحه"} onClick={() => setFullTiles((value) => !value)}>
                <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M3 6V3h3M10 3h3v3M13 10v3h-3M6 13H3v-3" /></svg>
              </IconBtn>
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-2 border-t border-slate-100 pt-2">
            <label className="text-[11px] text-slate-500">مرتب‌سازی
              <select className="input mt-1 !w-36 !px-2 !py-1 text-xs" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                <option value="severity">اخطار و مشمول تعطیلی</option>
                <option value="code">کد منطقه</option>
              </select>
            </label>
            <label className="text-[11px] text-slate-500">وضعیت
              <select className="input mt-1 !w-44 !px-2 !py-1 text-xs" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="all">همه</option>
                <option value="alert">بحرانی</option>
                <option value="warning">مشمول تعطیلی (فاقد تایید استان)</option>
                <option value="calm">زیر هشدار</option>
              </select>
            </label>
            <label className="text-[11px] text-slate-500">جستجو
              <input className="input mt-1 !w-40 !px-2 !py-1 text-xs" placeholder="کد یا نام منطقه" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
          </div>
          <div className="flex flex-wrap gap-1 border-t border-slate-100 pt-2">
            {Object.entries(DISTRICT_TONE).map(([key, tone]) => (
              <button key={key} type="button" className={`rounded-full border px-2 py-0.5 text-[11px] ${tone.box} ${tone.title} ${statusFilter === key ? "ring-1 ring-slate-700" : ""}`} onClick={() => setStatusFilter(statusFilter === key ? "all" : key)}>{tone.label}</button>
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2">
          <div className="mb-1 text-[11px] font-medium text-slate-500">راهنمای آستانه</div>
          <ThresholdGuide rules={data.rules} />
        </div>
        <div className="card p-3 space-y-2">
          <div className="text-sm font-bold">مناطق</div>
        <div className={tileSize === "small" ? "grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-2" : fullTiles ? "grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-3" : "grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3"}>
          {districts.map((item) => {
            const tone = DISTRICT_TONE[districtTone(item.district, data.rules)];
            const active = open === item.districtCode;
            return (
              <button key={item.districtCode} type="button" onClick={() => setOpen(active ? "" : item.districtCode)} className={`rounded-xl border-2 text-right ${tone.box} ${active ? "ring-2 ring-slate-700" : ""} ${tileSize === "small" ? "p-2" : "p-3"}`}>
                <div className={`font-bold leading-5 ${tone.title} ${tileSize === "small" ? "text-xs" : "text-sm"}`}>منطقه {fa(item.districtCode)}</div>
                {tileSize === "large" ? <div className="text-xs mt-1">{item.schools?.[0]?.districtName || ""}</div> : null}
                <div className={`font-bold ${tone.title} ${tileSize === "small" ? "text-sm mt-1" : "text-lg mt-2"}`}>{pct(item.district.percent)}٪</div>
                {tileSize === "large" ? <div className="text-xs mt-1">{fa(item.district.care)} دانش‌آموز نیازمند مراقبت از {fa(item.district.total)}</div> : null}
                {tileSize === "large" ? <div className="text-xs mt-2">{item.district.decision?.action === "confirm" ? "منطقه تعطیل (تایید استان)" : item.district.warning ? "منطقه مشمول تعطیلی (فاقد تایید استان)" : tone.label}</div> : null}
              </button>
            );
          })}
        </div>
        {!districts.length ? <p className="text-sm text-slate-500">منطقه‌ای با این فیلتر پیدا نشد.</p> : null}
        </div>
        {opened ? (
          <div className={`card p-4 space-y-3 border-2 ${DISTRICT_TONE[districtTone(opened.district, data.rules)].box}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold">آمار و جزئیات منطقه {fa(opened.districtCode)} {opened.schools?.[0]?.districtName || ""}</div>
              <button type="button" className="btn-outline" onClick={() => setOpen("")}>بستن</button>
            </div>
            <DistrictGraphic item={opened} rules={data.rules} />
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {opened.district.warning || opened.district.decision?.action === "confirm" ? <label className="flex items-center gap-1"><input type="checkbox" checked={selected.includes(opened.districtCode)} onChange={() => setSelected(toggle(selected, opened.districtCode))} />انتخاب برای تایید یا لغو</label> : null}
              <Badge item={opened.district} scope="district" />
              {opened.district.decision?.action === "request" ? <span className="text-amber-800">درخواست رییس اداره ثبت شده</span> : null}
              {closedText(opened.district) ? <span>{closedText(opened.district)}</span> : null}
            </div>
            <ClosureCalendar anchorDay={dayKey} slots={slots} onChange={setSlots} />
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-primary" disabled={busy || !selected.length || !slots.length} onClick={() => act("confirm")}>تایید تعطیلی منطقه</button>
              <button type="button" className="btn-outline" disabled={busy || !(report.districts || []).some((item) => item.district.decision?.action === "confirm" && selected.includes(item.districtCode))} onClick={() => act("cancel", (report.districts || []).filter((item) => item.district.decision?.action === "confirm" && selected.includes(item.districtCode)).map((item) => ({ scope: "district", districtCode: item.districtCode })))}>لغو تایید مناطق انتخاب‌شده</button>
              <button type="button" className="btn-outline" disabled={busy || !(report.districts || []).some((item) => item.district.decision?.action === "confirm")} onClick={() => act("cancel", (report.districts || []).filter((item) => item.district.decision?.action === "confirm").map((item) => ({ scope: "district", districtCode: item.districtCode })))}>لغو تایید همه مناطق</button>
              <button type="button" className="btn-danger" disabled={busy || !selected.length} onClick={() => act("reject")}>رد</button>
            </div>
            <ReviewTable report={opened} selected={[]} setSelected={() => {}} allowClass={false} showStats={false} schoolsStartClosed />
          </div>
        ) : null}
      </div>
      <CareTrend focusCode={open} />
    </div>
  );
}
