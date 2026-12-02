"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { ROLES } from "@/lib/constants";
import ExcelImport from "@/components/ExcelImport";
import Pagination from "@/components/Pagination";
import { usePagedList } from "@/lib/usePagedList";
import { ActionRow } from "@/components/Feedback";
import { toFaDigits } from "@/lib/dates";
import {
  ORG_ADMIN_TYPES,
  ORG_FEATURES,
  ORG_GENDERS,
  ORG_GRADES,
  ORG_LEVELS,
  ORG_LOCATIONS,
  ORG_MAJORS,
  ORG_NATURES,
  ORG_YEAR_PERIODS,
} from "@/lib/orgUnitLookups";

const empty = {
  provinceCode: "",
  provinceName: "",
  districtCode: "",
  districtName: "",
  schoolCode: "",
  schoolName: "",
  adminType: "",
  feature: "",
  nature: "",
  location: "",
  gender: "",
  yearPeriod: "",
  academicYear: "",
  major: "",
  classTitle: "",
  gradeList: "",
  gradeCount: "",
  grade: "",
  level: "",
  girlCount: "",
  boyCount: "",
  studentCount: "",
};

const LEVEL_TONES = {
  "دوره ابتدایی توصیفی": { chip: "bg-sky-100 text-sky-900", panel: "bg-sky-50", line: "border-sky-400", grade: "bg-sky-100" },
  "ابتدايي استثنايي": { chip: "bg-violet-100 text-violet-900", panel: "bg-violet-50", line: "border-violet-400", grade: "bg-violet-100" },
  "متوسطه اول پيش حرفه اي استثنايي": { chip: "bg-amber-100 text-amber-950", panel: "bg-amber-50", line: "border-amber-400", grade: "bg-amber-100" },
  "دوره دوم متوسطه کاردانش خاص دانش آموزان با نیاز های ویژه": { chip: "bg-rose-100 text-rose-900", panel: "bg-rose-50", line: "border-rose-400", grade: "bg-rose-100" },
  "متوسطه اول  استثنايي": { chip: "bg-fuchsia-100 text-fuchsia-900", panel: "bg-fuchsia-50", line: "border-fuchsia-400", grade: "bg-fuchsia-100" },
  "متوسطه دوم - هنرستان فنی": { chip: "bg-blue-100 text-blue-900", panel: "bg-blue-50", line: "border-blue-500", grade: "bg-blue-100" },
  "متوسطه دوم - هنرستان کاردانش": { chip: "bg-orange-100 text-orange-950", panel: "bg-orange-50", line: "border-orange-400", grade: "bg-orange-100" },
  "متوسطه دوم - نظری": { chip: "bg-emerald-100 text-emerald-900", panel: "bg-emerald-50", line: "border-emerald-500", grade: "bg-emerald-100" },
  "کودکستان دوره دوم": { chip: "bg-pink-100 text-pink-900", panel: "bg-pink-50", line: "border-pink-400", grade: "bg-pink-100" },
  "کودکستان دوره اول و دوم": { chip: "bg-teal-100 text-teal-900", panel: "bg-teal-50", line: "border-teal-500", grade: "bg-teal-100" },
  "کاردانش استثنايي": { chip: "bg-indigo-100 text-indigo-900", panel: "bg-indigo-50", line: "border-indigo-400", grade: "bg-indigo-100" },
  "متوسطه دوم استثنايي": { chip: "bg-cyan-100 text-cyan-950", panel: "bg-cyan-50", line: "border-cyan-500", grade: "bg-cyan-100" },
  "دوره متوسطه اول": { chip: "bg-lime-100 text-lime-950", panel: "bg-lime-50", line: "border-lime-500", grade: "bg-lime-100" },
  "کودکستان استثنايي": { chip: "bg-purple-100 text-purple-900", panel: "bg-purple-50", line: "border-purple-400", grade: "bg-purple-100" },
};

const DEFAULT_TONE = { chip: "bg-slate-100 text-slate-700", panel: "bg-slate-50", line: "border-slate-300", grade: "bg-slate-100" };

function levelTone(level) {
  return LEVEL_TONES[level] || DEFAULT_TONE;
}

function options(list, current) {
  const values = current && !list.includes(current) ? [current, ...list] : list;
  return values.map((item) => (
    <option key={item} value={item}>
      {item}
    </option>
  ));
}

function Field({ label, children }) {
  return (
    <label className="block text-sm text-slate-600">
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  );
}

function countDigits(value) {
  const en = String(value ?? "")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/\D/g, "");
  return Number(en) || 0;
}

export default function OrgUnitsPage() {
  const { list, page, limit, total, pages, apply } = usePagedList();
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState(null);
  const [q, setQ] = useState("");
  const [level, setLevel] = useState("");
  const [openCode, setOpenCode] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [years, setYears] = useState([]);
  const [msg, setMsg] = useState("");
  const [msgType, setMsgType] = useState("error");
  const [activeRole, setActiveRole] = useState("");
  const [roleReady, setRoleReady] = useState(false);
  const canBulkImport = roleReady && activeRole !== ROLES.district_it;
  const classLocked = activeRole === ROLES.district_it;

  async function load(nextPage = page, nextLimit = limit, query = q, nextLevel = level) {
    const sp = new URLSearchParams({
      grouped: "1",
      q: query,
      page: String(nextPage),
      limit: String(nextLimit),
    });
    if (nextLevel) sp.set("level", nextLevel);
    const d = await api(`/api/org-units?${sp}`);
    if (!(d.list || []).length && (d.page || nextPage) > 1) {
      return load((d.page || nextPage) - 1, nextLimit, query, nextLevel);
    }
    apply(d, nextPage, nextLimit);
  }

  useEffect(() => {
    Promise.all([load(1), api("/api/settings").catch(() => ({ settings: {} })), api("/api/auth/me").catch(() => ({ user: null }))])
      .then(([, s, me]) => {
        setYears(s.settings?.academicYears || []);
        setActiveRole(me.user?.activeRole || "");
        setRoleReady(true);
      })
      .catch((e) => {
        setMsg(e.message);
        setMsgType("error");
      });
  }, []);

  function set(key, value) {
    setForm((current) => {
      const next = { ...current, [key]: value };
      if (key === "girlCount" || key === "boyCount") {
        next.studentCount = String(countDigits(next.girlCount) + countDigits(next.boyCount));
      }
      return next;
    });
  }

  async function save(e) {
    e.preventDefault();
    setMsg("");
    try {
      if (editing) await api(`/api/org-units/${editing}`, { method: "PUT", body: form });
      else await api("/api/org-units", { method: "POST", body: form });
      setForm(empty);
      setEditing(null);
      setFormOpen(false);
      await load(1);
      setMsgType("success");
      setMsg(editing ? "واحد سازمانی ویرایش شد" : "واحد سازمانی ثبت شد");
    } catch (err) {
      setMsgType("error");
      setMsg(err.message);
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">اطلاعات واحد سازمانی</h1>
      <div className="card p-4 space-y-3">
        <a className="btn-outline inline-flex" href="/api/org-units/export">
          دریافت اکسل
        </a>
        {canBulkImport ? (
          <>
            <ExcelImport url="/api/org-units/import" onDone={() => load(1)} />
            <p className="text-xs text-slate-500">
              ستون‌ها: کد استان، نام استان، کد منطقه، نام منطقه، کد مدرسه، نام مدرسه، نوع اداره، ویژگی مدرسه، ماهیت مدرسه، محل مدرسه، جنسیت، سال/دوره، سال تحصیلی، رشته، عنوان کلاس، لیست پایه، تعداد پایه، پایه کلاس، دوره، تعداد دانش‌آموز دختر و پسر و جمع کل.
            </p>
          </>
        ) : null}
      </div>
      {formOpen ? (
      <form onSubmit={save} className="card p-4 grid md:grid-cols-3 gap-3">
        <div className="md:col-span-3 font-bold">{editing ? "ویرایش کلاس" : "افزودن کلاس"}</div>
        {classLocked ? (
          <p className="md:col-span-3 text-sm text-slate-600">
            فقط عنوان کلاس و تعداد دانش‌آموز دختر و پسر قابل تغییر است. سایر مشخصات از همین واحد سازمانی می‌ماند و جمع دانش‌آموزان از روی تعداد دختر و پسر محاسبه می‌شود.
          </p>
        ) : null}
        <Field label="کد استان">
          <input className="input" value={form.provinceCode} onChange={(e) => set("provinceCode", e.target.value)} disabled={classLocked} />
        </Field>
        <Field label="نام استان">
          <input className="input" value={form.provinceName} onChange={(e) => set("provinceName", e.target.value)} disabled={classLocked} />
        </Field>
        <Field label="کد منطقه">
          <input className="input" value={form.districtCode} onChange={(e) => set("districtCode", e.target.value)} disabled={classLocked} />
        </Field>
        <Field label="نام منطقه">
          <input className="input" value={form.districtName} onChange={(e) => set("districtName", e.target.value)} disabled={classLocked} />
        </Field>
        <Field label="کد مدرسه">
          <input className="input" value={form.schoolCode} onChange={(e) => set("schoolCode", e.target.value)} required disabled={classLocked} />
        </Field>
        <Field label="نام مدرسه">
          <input className="input" value={form.schoolName} onChange={(e) => set("schoolName", e.target.value)} disabled={classLocked} />
        </Field>
        <Field label="نوع اداره">
          <select className="input" value={form.adminType} onChange={(e) => set("adminType", e.target.value)} disabled={classLocked}>
            <option value="">انتخاب کنید</option>
            {options(ORG_ADMIN_TYPES, form.adminType)}
          </select>
        </Field>
        <Field label="ویژگی مدرسه">
          <select className="input" value={form.feature} onChange={(e) => set("feature", e.target.value)} disabled={classLocked}>
            <option value="">انتخاب کنید</option>
            {options(ORG_FEATURES, form.feature)}
          </select>
        </Field>
        <Field label="ماهیت مدرسه">
          <select className="input" value={form.nature} onChange={(e) => set("nature", e.target.value)} disabled={classLocked}>
            <option value="">انتخاب کنید</option>
            {options(ORG_NATURES, form.nature)}
          </select>
        </Field>
        <Field label="محل مدرسه">
          <select className="input" value={form.location} onChange={(e) => set("location", e.target.value)} disabled={classLocked}>
            <option value="">انتخاب کنید</option>
            {options(ORG_LOCATIONS, form.location)}
          </select>
        </Field>
        <Field label="جنسیت">
          <select className="input" value={form.gender} onChange={(e) => set("gender", e.target.value)} disabled={classLocked}>
            <option value="">انتخاب کنید</option>
            {options(ORG_GENDERS, form.gender)}
          </select>
        </Field>
        <Field label="سال/دوره">
          <select className="input" value={form.yearPeriod} onChange={(e) => set("yearPeriod", e.target.value)} disabled={classLocked}>
            <option value="">انتخاب کنید</option>
            {options(ORG_YEAR_PERIODS, form.yearPeriod)}
          </select>
        </Field>
        <Field label="سال تحصیلی">
          <input className="input" list="academic-years" value={form.academicYear} onChange={(e) => set("academicYear", e.target.value)} disabled={classLocked} />
          <datalist id="academic-years">
            {years.map((year) => (
              <option key={year} value={year} />
            ))}
          </datalist>
        </Field>
        <Field label="رشته">
          <select className="input" value={form.major} onChange={(e) => set("major", e.target.value)} disabled={classLocked}>
            <option value="">انتخاب کنید</option>
            {options(ORG_MAJORS, form.major)}
          </select>
        </Field>
        <Field label="عنوان کلاس">
          <input className="input" value={form.classTitle} onChange={(e) => set("classTitle", e.target.value)} required={classLocked} />
        </Field>
        <Field label="لیست پایه">
          <input className="input" value={form.gradeList} onChange={(e) => set("gradeList", e.target.value)} disabled={classLocked} />
        </Field>
        <Field label="تعداد پایه">
          <input className="input" value={form.gradeCount} onChange={(e) => set("gradeCount", e.target.value)} disabled={classLocked} />
        </Field>
        <Field label="پایه کلاس">
          <select className="input" value={form.grade} onChange={(e) => set("grade", e.target.value)} disabled={classLocked}>
            <option value="">انتخاب کنید</option>
            {options(ORG_GRADES, form.grade)}
          </select>
        </Field>
        <Field label="دوره">
          <select className="input" value={form.level} onChange={(e) => set("level", e.target.value)} disabled={classLocked}>
            <option value="">انتخاب کنید</option>
            {options(ORG_LEVELS, form.level)}
          </select>
        </Field>
        <Field label="تعداد دانش‌آموز دختر">
          <input className="input" value={form.girlCount} onChange={(e) => set("girlCount", e.target.value)} />
        </Field>
        <Field label="تعداد دانش‌آموز پسر">
          <input className="input" value={form.boyCount} onChange={(e) => set("boyCount", e.target.value)} />
        </Field>
        <Field label="جمع کل دانش‌آموزان">
          <input className="input" value={form.studentCount} readOnly disabled />
        </Field>
        <div className="md:col-span-3">
          <ActionRow message={msg} type={msgType}>
            <button className="btn-primary">{editing ? "ویرایش" : "افزودن"}</button>
            <button type="button" className="btn-outline" onClick={() => { setEditing(null); setForm(empty); setFormOpen(false); }}>
              بستن
            </button>
          </ActionRow>
        </div>
      </form>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <input className="input max-w-sm" placeholder="جستجو کد یا نام مدرسه" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input max-w-xs" value={level} onChange={(e) => setLevel(e.target.value)}>
          <option value="">همه دوره‌ها</option>
          {ORG_LEVELS.map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
        <button className="btn-outline" type="button" onClick={() => load(1, limit, q, level)}>
          اعمال فیلتر
        </button>
        {classLocked ? null : (
          <button className="btn-primary" type="button" onClick={() => { setEditing(null); setForm({ ...empty, level }); setFormOpen(true); }}>
            افزودن کلاس
          </button>
        )}
      </div>
      <div className="space-y-3">
        {list.map((school) => {
          const open = openCode === school.schoolCode;
          const levels = school.levels?.length ? school.levels : String(school.level || "").split("، ").filter(Boolean);
          const tone = levelTone(levels[0]);
          return (
            <section key={school.schoolCode} className={`card overflow-hidden border-s-4 ${tone.line}`}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 bg-white px-4 py-3 text-right hover:bg-slate-50"
                onClick={() => setOpenCode(open ? "" : school.schoolCode)}
              >
                <span>
                  <span className="font-bold">{school.schoolName || "بدون نام"}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                    <span>کد واحد سازمانی {toFaDigits(school.schoolCode)}</span>
                    {school.districtName ? <span>· {school.districtName}</span> : null}
                    {school.academicYear ? <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">{school.academicYear}</span> : null}
                    {levels.map((item) => (
                      <span key={item} className={`rounded-full px-2 py-0.5 font-medium ${levelTone(item).chip}`}>
                        {item}
                      </span>
                    ))}
                  </span>
                </span>
                <span className="text-xs text-slate-600 shrink-0">
                  {toFaDigits(school.classCount)} کلاس · {toFaDigits(school.studentCount)} دانش‌آموز
                  <span className="block">{open ? "بستن" : "نمایش پایه‌ها"}</span>
                </span>
              </button>
              {open ? (
                <div className={`border-t px-4 py-4 space-y-4 ${tone.panel}`}>
                  {(school.grades || []).map((grade) => (
                    <div key={grade.grade} className="overflow-hidden rounded-xl border border-white bg-white shadow-sm">
                      <div className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm ${tone.grade}`}>
                        <b>پایه {grade.grade}</b>
                        <span className="text-xs text-slate-600">
                          {toFaDigits(grade.classCount)} کلاس · دختر {toFaDigits(grade.girlCount)} · پسر {toFaDigits(grade.boyCount)} · جمع {toFaDigits(grade.studentCount)}
                        </span>
                      </div>
                      <ul className="divide-y">
                        {(grade.titles || []).map((title) => {
                          const majors = [...new Set((title.rows || []).map((row) => String(row.major || "").trim()).filter(Boolean))];
                          return (
                          <li key={title.title} className="px-3 py-2 text-sm">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="flex flex-wrap items-center gap-2">
                                <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-bold text-white">کلاس {title.title}</span>
                                {majors.map((major) => (
                                  <span key={major} className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-600">
                                    رشته: {major}
                                  </span>
                                ))}
                                <span className="text-xs text-slate-500">{toFaDigits(title.count)} مورد</span>
                              </span>
                              <span className="text-xs text-slate-600">
                                دختر {toFaDigits(title.girlCount)} · پسر {toFaDigits(title.boyCount)} · جمع {toFaDigits(title.studentCount)}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap gap-2">
                              {(title.rows || []).map((row) => (
                                <span key={row._id} className="inline-flex items-center gap-2 text-xs text-slate-500">
                                  <button
                                    type="button"
                                    className="text-sky-700"
                                    onClick={() => {
                                      const girlCount = row.girlCount ?? "";
                                      const boyCount = row.boyCount ?? "";
                                      setEditing(row._id);
                                      setForm({
                                        ...empty,
                                        ...row,
                                        gradeCount: row.gradeCount ?? "",
                                        girlCount,
                                        boyCount,
                                        studentCount: String(countDigits(girlCount) + countDigits(boyCount)),
                                      });
                                      setFormOpen(true);
                                    }}
                                  >
                                    ویرایش
                                  </button>
                                  {classLocked ? null : (
                                  <button
                                    type="button"
                                    className="text-red-700"
                                    onClick={async () => {
                                      try {
                                        await api(`/api/org-units/${row._id}`, { method: "DELETE" });
                                        await load();
                                      } catch (err) {
                                        setMsg(err.message);
                                        setMsgType("error");
                                      }
                                    }}
                                  >
                                    حذف
                                  </button>
                                  )}
                                </span>
                              ))}
                            </div>
                          </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => {
                      const profile = school.profile || {};
                      setEditing(null);
                      setForm({
                        ...empty,
                        ...profile,
                        classTitle: "",
                        girlCount: "",
                        boyCount: "",
                        studentCount: "",
                        ...(classLocked
                          ? {}
                          : {
                              grade: "",
                              major: "",
                              gradeList: "",
                              gradeCount: "",
                              level: level || profile.level || "",
                              academicYear: profile.academicYear || "",
                            }),
                      });
                      setFormOpen(true);
                    }}
                  >
                    افزودن کلاس به این واحد
                  </button>
                </div>
              ) : null}
            </section>
          );
        })}
        {!list.length ? <p className="text-sm text-slate-500">واحدی با این فیلتر پیدا نشد.</p> : null}
      </div>
      <Pagination page={page} pages={pages} total={total} limit={limit} onPage={(p) => load(p, limit, q, level)} onLimit={(l) => load(1, l, q, level)} />
    </div>
  );
}
