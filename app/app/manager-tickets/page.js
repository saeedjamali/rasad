"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { toFaDigits } from "@/lib/dates";
import Feedback from "@/components/Feedback";

const STATUS = {
  pending: "در انتظار بررسی",
  approved: "تایید شده",
  rejected: "رد شده",
};

export default function ManagerTicketsPage() {
  const [list, setList] = useState([]);
  const [filter, setFilter] = useState("pending");
  const [msg, setMsg] = useState("");
  const [msgType, setMsgType] = useState("error");
  const [busyId, setBusyId] = useState("");

  function load() {
    return api("/api/manager-tickets").then((d) => setList(d.list || []));
  }

  useEffect(() => {
    load().catch((e) => {
      setMsgType("error");
      setMsg(e.message);
    });
  }, []);

  async function review(id, action) {
    setBusyId(id);
    setMsg("");
    try {
      const res = await api(`/api/manager-tickets/${id}`, { method: "POST", body: { action } });
      setMsgType(res.smsOk === false ? "error" : "success");
      setMsg(action === "reject" ? "درخواست رد شد." : res.smsOk === false ? `کاربر در فهرست کاربران ثبت شد و رمز ورود برابر کد پرسنلی است. ${res.message || ""}`.trim() : "کاربر در فهرست کاربران ثبت شد، رمز ورود برابر کد پرسنلی است و پیامک تایید ارسال شد.");
      await load();
    } catch (e) {
      setMsgType("error");
      setMsg(e.message);
    } finally {
      setBusyId("");
    }
  }

  const visible = list.filter((item) => filter === "all" || item.status === filter);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">دریافت تیکت مدیران</h1>
        <p className="mt-1 text-sm text-slate-500">درخواست مدیرانی که امکان ورود نداشته‌اند. نام از جدول اطلاعات پرسنل خوانده می‌شود.</p>
      </div>
      <Feedback message={msg} type={msgType} />
      <div className="flex flex-wrap gap-2">
        {Object.entries({ pending: "در انتظار", approved: "تایید شده", rejected: "رد شده", all: "همه" }).map(([key, label]) => (
          <button key={key} type="button" className={filter === key ? "btn-primary" : "btn-outline"} onClick={() => setFilter(key)}>{label}</button>
        ))}
      </div>
      {!visible.length ? <div className="card p-4 text-sm text-slate-500">درخواستی در این فهرست نیست.</div> : null}
      <div className="space-y-3">
        {visible.map((item) => (
          <article key={item._id} className="card space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold">{item.fullName || "نام در اطلاعات پرسنل نیست"}</div>
              <span className={`rounded-full px-2 py-0.5 text-xs ${item.status === "approved" ? "bg-emerald-100 text-emerald-800" : item.status === "rejected" ? "bg-slate-100 text-slate-600" : "bg-amber-100 text-amber-800"}`}>{STATUS[item.status] || item.status}</span>
            </div>
            <div className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div><div className="text-xs text-slate-500">کد پرسنلی</div><div>{toFaDigits(item.personnelCode)}</div></div>
              <div><div className="text-xs text-slate-500">شماره همراه</div><div>{toFaDigits(item.mobile)}</div></div>
              <div><div className="text-xs text-slate-500">کد واحد سازمانی</div><div>{toFaDigits(item.schoolCode)}{item.schoolName ? `، ${item.schoolName}` : ""}</div></div>
              <div><div className="text-xs text-slate-500">منطقه</div><div>{toFaDigits(item.districtCode)}{item.districtName ? `، ${item.districtName}` : ""}</div></div>
            </div>
            {item.note ? (
              <div className="text-sm">
                <div className="text-xs text-slate-500">توضیحات</div>
                <p className="mt-1 whitespace-pre-wrap leading-6">{item.note}</p>
              </div>
            ) : null}
            {item.status === "pending" ? (
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-primary" disabled={busyId === item._id} onClick={() => review(item._id, "approve")}>تایید و ساخت کاربر</button>
                <button type="button" className="btn-danger" disabled={busyId === item._id} onClick={() => review(item._id, "reject")}>رد</button>
              </div>
            ) : null}
          </article>
        ))}
      </div>
    </div>
  );
}
