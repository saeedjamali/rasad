"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/client";
import { ROLE_LABELS, ROLES } from "@/lib/constants";
import Feedback, { ActionRow } from "@/components/Feedback";
import ExcelImport from "@/components/ExcelImport";
import RegionSelect from "@/components/RegionSelect";
import Pagination from "@/components/Pagination";
import { usePagedList } from "@/lib/usePagedList";

const empty = {
  mobile: "",
  personnelCode: "",
  fullName: "",
  roles: [ROLES.personnel],
  districtCode: "",
  provinceCode: "17",
  schoolCodes: "",
  password: "",
  isActive: true,
  isLocked: false,
};

const DISTRICT_ROLES = [ROLES.org_unit_manager, ROLES.district_transfer];

function codeList(value) {
  return String(value || "").split(/[,،;\s]+/).map((part) => part.trim()).filter(Boolean);
}

function SchoolMultiSelect({ schools, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const box = useRef(null);
  const selected = codeList(value);
  const filtered = useMemo(() => {
    const text = q.trim();
    if (!text) return schools;
    return schools.filter((school) => school.schoolCode.includes(text) || String(school.schoolName || "").includes(text));
  }, [q, schools]);

  useEffect(() => {
    function onDoc(e) {
      if (!box.current?.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  function toggle(code) {
    const next = selected.includes(code) ? selected.filter((item) => item !== code) : [...selected, code];
    onChange(next.join("، "));
  }

  return (
    <div ref={box} className="relative mt-1">
      <button type="button" className="input text-start" onClick={() => setOpen((current) => !current)}>
        {selected.length ? `${selected.length} واحد سازمانی انتخاب شده` : "انتخاب واحد سازمانی"}
      </button>
      {selected.length ? (
        <div className="mt-2 flex flex-wrap gap-1">
          {selected.map((code) => {
            const school = schools.find((item) => item.schoolCode === code);
            return (
              <button key={code} type="button" className="rounded-full bg-slate-100 px-2 py-0.5 text-xs" onClick={() => toggle(code)}>
                {code}{school?.schoolName ? ` — ${school.schoolName}` : ""} ×
              </button>
            );
          })}
        </div>
      ) : null}
      {open ? (
        <div className="absolute z-20 mt-1 w-full rounded-lg border border-slate-200 bg-white p-2 shadow-lg space-y-2">
          <input className="input" placeholder="جستجوی کد یا نام واحد" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="max-h-52 overflow-auto space-y-1">
            {filtered.length ? filtered.map((school) => (
              <label key={school.schoolCode} className="flex items-center gap-2 rounded px-1 py-1 hover:bg-slate-50">
                <input type="checkbox" checked={selected.includes(school.schoolCode)} onChange={() => toggle(school.schoolCode)} />
                <span>{school.schoolCode}{school.schoolName ? ` — ${school.schoolName}` : ""}</span>
              </label>
            )) : <p className="text-xs text-slate-500 px-1">واحدی با این جستجو پیدا نشد.</p>}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function UsersPage() {
  const { list, page, limit, total, pages, apply } = usePagedList();
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState(null);
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [msg, setMsg] = useState("");
  const [msgType, setMsgType] = useState("error");
  const [rowMsg, setRowMsg] = useState(null);
  const [me, setMe] = useState(null);
  const [schools, setSchools] = useState([]);
  const districtMode = me?.activeRole === ROLES.district_it;
  const roleChoices = districtMode
    ? DISTRICT_ROLES.map((key) => [key, ROLE_LABELS[key]])
    : Object.entries(ROLE_LABELS);

  function blankForm() {
    if (!districtMode) return empty;
    return {
      ...empty,
      roles: [ROLES.org_unit_manager],
      districtCode: me?.districtCode || "",
      provinceCode: me?.provinceCode || "17",
    };
  }

  async function load(nextPage = page, nextLimit = limit, filters = {}) {
    const query = filters.q !== undefined ? filters.q : q;
    const roleFilter = filters.role !== undefined ? filters.role : role;
    const sp = new URLSearchParams();
    if (query) sp.set("q", query);
    if (roleFilter) sp.set("role", roleFilter);
    sp.set("page", String(nextPage));
    sp.set("limit", String(nextLimit));
    const d = await api(`/api/users?${sp}`);
    if (!(d.list || []).length && (d.page || nextPage) > 1) {
      return load((d.page || nextPage) - 1, nextLimit, { q: query, role: roleFilter });
    }
    apply(d, nextPage, nextLimit);
  }
  useEffect(() => {
    api("/api/auth/me")
      .then(async (d) => {
        setMe(d.user);
        if (d.user?.activeRole === ROLES.district_it) {
          setForm((current) => ({
            ...current,
            roles: [ROLES.org_unit_manager],
            districtCode: d.user.districtCode || "",
            provinceCode: d.user.provinceCode || current.provinceCode,
          }));
          try {
            const lookup = await api("/api/users?lookup=schools");
            setSchools(lookup.schools || []);
          } catch (err) {
            setMsg(err.message);
          }
        }
        await load(1);
      })
      .catch((e) => setMsg(e.message));
  }, []);

  function toggleRole(r) {
    setForm((f) => ({
      ...f,
      roles: f.roles.includes(r) ? f.roles.filter((x) => x !== r) : [...f.roles, r],
    }));
  }

  async function lockRole(isLocked) {
    if (!role) return;
    const label = ROLE_LABELS[role] || role;
    const scopeText = districtMode ? " در منطقه شما" : "";
    const verb = isLocked ? "قفل شوند" : "باز شوند";
    if (!confirm(`همه کاربران نقش «${label}»${scopeText} ${verb}؟ حساب خودتان شامل این عملیات نمی‌شود.`)) return;
    try {
      const result = await api("/api/users", { method: "PATCH", body: { role, isLocked } });
      await load();
      setMsgType("success");
      setMsg(isLocked ? `${result.matched || 0} کاربر این نقش قفل شد` : `قفل ${result.matched || 0} کاربر این نقش باز شد`);
    } catch (err) {
      setMsgType("error");
      setMsg(err.message);
    }
  }

  async function save(e) {
    e.preventDefault();
    try {
      if (editing) await api(`/api/users/${editing}`, { method: "PUT", body: form });
      else await api("/api/users", { method: "POST", body: form });
      setForm(blankForm());
      setEditing(null);
      load();
      setMsgType("success");
      setMsg("ذخیره شد");
    } catch (err) {
      setMsgType("error");
      setMsg(err.message);
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">مدیریت کاربران</h1>
      {districtMode ? (
        <p className="text-sm text-slate-600">
          کاربران منطقه {me?.districtCode} نمایش داده می‌شوند. نقش قابل ثبت: مدیر واحد سازمانی و کارشناس انتقالات منطقه. کد واحد سازمانی فقط از واحدهای همین منطقه انتخاب می‌شود.
        </p>
      ) : (
      <div className="card p-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          <a className="btn-outline inline-flex" href="/api/users/template">
            دریافت فایل خام
          </a>
          <a className="btn-outline inline-flex" href="/api/users/export">
            دریافت اکسل کاربران
          </a>
        </div>
        <ExcelImport url="/api/users/import" onDone={() => load(1)} />
        <p className="text-xs text-slate-500">
          فایل خام دو شیت دارد: کاربران و توضیحات. برای نقش‌های منطقه کد منطقه و برای مدیر واحد سازمانی کد واحد سازمانی لازم است. اگر یک شماره همراه در چند ردیف با کدهای واحد سازمانی متفاوت باشد، همه آن کدها برای همان مدیر جمع می‌شوند.
        </p>
      </div>
      )}
      <form onSubmit={save} className="card p-4 grid md:grid-cols-3 gap-3">
        <input className="input" placeholder="شماره همراه" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} required />
        <input className="input" placeholder="کد پرسنلی" value={form.personnelCode} onChange={(e) => setForm({ ...form, personnelCode: e.target.value })} required />
        <input className="input" placeholder="نام" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
        <label className="text-sm md:col-span-1">
          منطقه
          <div className="mt-1">
            <RegionSelect
              value={form.districtCode}
              onlyCode={districtMode ? me?.districtCode : ""}
              onChange={(code, region) =>
                setForm({
                  ...form,
                  districtCode: districtMode ? me?.districtCode || "" : code,
                  provinceCode: region?.provinceCode || form.provinceCode,
                })
              }
            />
          </div>
        </label>
        <input className="input" placeholder="کد استان" value={form.provinceCode} disabled={districtMode} onChange={(e) => setForm({ ...form, provinceCode: e.target.value })} />
        <input className="input" placeholder="رمز عبور (اختیاری)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        <label className="text-sm md:col-span-3">
          کدهای واحد سازمانی
          {districtMode ? (
            schools.length ? (
              <SchoolMultiSelect schools={schools} value={form.schoolCodes} onChange={(schoolCodes) => setForm({ ...form, schoolCodes })} />
            ) : <p className="mt-1 text-xs text-slate-500">واحد سازمانی برای این منطقه ثبت نشده است.</p>
          ) : (
          <input
            className="input mt-1"
            placeholder="چند کد را با ویرگول جدا کنید، مثلاً 54308009، 54308010"
            value={form.schoolCodes}
            onChange={(e) => setForm({ ...form, schoolCodes: e.target.value })}
          />
          )}
        </label>
        <div className="md:col-span-3 flex flex-wrap gap-3 text-sm">
          {roleChoices.map(([k, v]) => (
            <label key={k} className="flex gap-1 items-center">
              <input type="checkbox" checked={form.roles.includes(k)} onChange={() => toggleRole(k)} />
              {v}
            </label>
          ))}
        </div>
        <div className="md:col-span-3 flex flex-wrap gap-4 text-sm">
          <label className="flex gap-1 items-center">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
            />
            فعال
          </label>
          <label className="flex gap-1 items-center">
            <input
              type="checkbox"
              checked={form.isLocked}
              onChange={(e) => setForm({ ...form, isLocked: e.target.checked })}
            />
            قفل شده
          </label>
        </div>
        <ActionRow message={msg} type={msgType}>
          <button className="btn-primary">{editing ? "ویرایش" : "کاربر جدید"}</button>
          {editing && (
            <button type="button" className="btn-outline" onClick={() => { setEditing(null); setForm(blankForm()); }}>
              انصراف
            </button>
          )}
        </ActionRow>
      </form>
      <div className="flex flex-wrap gap-2 items-end">
        <label className="text-sm">
          جستجو
          <input
            className="input mt-1 min-w-56"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") load(1);
            }}
            placeholder="موبایل، کد پرسنلی، نام، منطقه، نقش"
          />
        </label>
        <label className="text-sm">
          نقش
          <select
            className="input mt-1 min-w-52"
            value={role}
            onChange={(e) => {
              const value = e.target.value;
              setRole(value);
              load(1, limit, { role: value });
            }}
          >
            <option value="">همه نقش‌ها</option>
            {roleChoices.map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <button className="btn-primary" onClick={() => load(1)}>
          جستجو
        </button>
        <button
          type="button"
          className="btn-outline"
          disabled={!role}
          onClick={() => lockRole(true)}
        >
          قفل کاربران این نقش
        </button>
        <button
          type="button"
          className="btn-outline"
          disabled={!role}
          onClick={() => lockRole(false)}
        >
          باز کردن قفل این نقش
        </button>
        {(q || role) && (
          <button
            type="button"
            className="btn-outline"
            onClick={() => {
              setQ("");
              setRole("");
              load(1, limit, { q: "", role: "" });
            }}
          >
            پاک کردن فیلتر
          </button>
        )}
      </div>
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>موبایل</th>
              <th>کد پرسنلی</th>
              <th>نام</th>
              <th>نقش‌ها</th>
              <th>منطقه</th>
              {districtMode ? <th>کد واحد سازمانی</th> : null}
              <th>وضعیت</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {list.map((u) => (
              <tr key={u._id} className={!u.isActive || u.isLocked ? "bg-slate-50 text-slate-500" : ""}>
                <td>{u.mobile}</td>
                <td>{u.personnelCode}</td>
                <td>{u.fullName}</td>
                <td>{(u.roles || []).map((r) => ROLE_LABELS[r]).join("، ")}</td>
                <td>{u.districtLabel || u.districtCode || "—"}</td>
                {districtMode ? <td>{(u.schoolCodes || []).join("، ") || "—"}</td> : null}
                <td>
                  {!u.isActive ? (
                    <span className="text-xs text-red-700">غیرفعال</span>
                  ) : u.isLocked ? (
                    <span className="text-xs text-amber-700">قفل شده</span>
                  ) : (
                    <span className="text-xs text-emerald-700">فعال</span>
                  )}
                </td>
                <td className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                  <button className="btn-outline" onClick={() => { setEditing(u._id); setForm({ ...blankForm(), ...u, roles: districtMode ? (u.roles || []).filter((role) => DISTRICT_ROLES.includes(role)) : u.roles, districtCode: districtMode ? me?.districtCode || "" : u.districtCode, schoolCodes: (u.schoolCodes || []).join("، "), password: "", isActive: u.isActive !== false, isLocked: !!u.isLocked }); }}>ویرایش</button>
                  <button
                    className="btn-outline"
                    onClick={async () => {
                      if (!confirm(`رمز عبور ${u.fullName || u.personnelCode} به کد پرسنلی برگردانده شود؟`)) return;
                      try {
                        await api(`/api/users/${u._id}`, { method: "PUT", body: { resetPassword: true } });
                        setRowMsg({ id: u._id, text: "رمز عبور به کد پرسنلی برگردانده شد", type: "success" });
                      } catch (err) {
                        setRowMsg({ id: u._id, text: err.message, type: "error" });
                      }
                    }}
                  >
                    ریست رمز
                  </button>
                  <button
                    className="btn-outline"
                    onClick={async () => {
                      try {
                        await api(`/api/users/${u._id}`, { method: "PUT", body: { isLocked: !u.isLocked } });
                        await load();
                        setRowMsg({ id: u._id, text: u.isLocked ? "قفل باز شد" : "حساب قفل شد", type: "success" });
                      } catch (err) {
                        setRowMsg({ id: u._id, text: err.message, type: "error" });
                      }
                    }}
                  >
                    {u.isLocked ? "باز کردن قفل" : "قفل کردن"}
                  </button>
                  <button
                    className="btn-outline"
                    onClick={async () => {
                      try {
                        await api(`/api/users/${u._id}`, { method: "PUT", body: { isActive: !u.isActive } });
                        await load();
                        setRowMsg({ id: u._id, text: u.isActive === false ? "حساب فعال شد" : "حساب غیرفعال شد", type: "success" });
                      } catch (err) {
                        setRowMsg({ id: u._id, text: err.message, type: "error" });
                      }
                    }}
                  >
                    {u.isActive === false ? "فعال کردن" : "غیرفعال کردن"}
                  </button>
                  {districtMode ? null : <button className="btn-danger" onClick={async () => {
                    if (!confirm("حذف؟")) return;
                    try {
                      await api(`/api/users/${u._id}`, { method: "DELETE" });
                      await load();
                      setMsgType("success");
                      setMsg("کاربر حذف شد");
                    } catch (err) {
                      setRowMsg({ id: u._id, text: err.message, type: "error" });
                    }
                  }}>حذف</button>}
                  </div>
                  {rowMsg?.id === u._id ? <Feedback message={rowMsg.text} type={rowMsg.type} /> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination
        page={page}
        pages={pages}
        total={total}
        limit={limit}
        onPage={(p) => load(p, limit)}
        onLimit={(l) => load(1, l)}
      />
    </div>
  );
}
