"use client";

import { useState } from "react";
import { api } from "@/lib/client";
import Feedback from "@/components/Feedback";

export default function ManagerLoginTicketForm() {
  const [personnelCode, setPersonnelCode] = useState("");
  const [mobile, setMobile] = useState("");
  const [schoolCode, setSchoolCode] = useState("");
  const [note, setNote] = useState("");
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [msgType, setMsgType] = useState("error");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      await api("/api/manager-tickets", { method: "POST", body: { personnelCode, mobile, schoolCode, note } });
      setPersonnelCode("");
      setMobile("");
      setSchoolCode("");
      setNote("");
      setMsgType("success");
      setMsg("درخواست شما برای کارشناس فناوری منطقه ثبت شد. نتیجه از طریق پیامک به همین شماره همراه اطلاع داده می‌شود.");
    } catch (err) {
      setMsgType("error");
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 border-t border-slate-100 pt-3">
      <button type="button" className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-right" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <span className="text-sm font-bold">فرم عدم امکان لاگین مدیر مدرسه</span>
        <span className="shrink-0 text-xs text-slate-500">{open ? "بستن" : "باز کردن"}</span>
      </button>
      {open ? (
        <form onSubmit={submit} className="mt-3 space-y-3 text-right">
          <p className="text-xs leading-6 text-slate-500">
            اگر مدیر واحد سازمانی امکان ورود ندارد، این فرم را پر کند تا موضوع به کارشناس فناوری منطقه همان واحد سازمانی برسد. نتیجه از طریق پیامک به همین شماره همراه اطلاع داده خواهد شد.
          </p>
          <label className="block text-sm text-slate-700">
            <span className="mb-1 block">کد پرسنلی</span>
            <input className="input" value={personnelCode} onChange={(e) => setPersonnelCode(e.target.value)} required />
          </label>
          <label className="block text-sm text-slate-700">
            <span className="mb-1 block">شماره همراه</span>
            <input className="input" dir="ltr" inputMode="numeric" placeholder="09xxxxxxxxx" value={mobile} onChange={(e) => setMobile(e.target.value)} required />
          </label>
          <label className="block text-sm text-slate-700">
            <span className="mb-1 block">کد واحد سازمانی</span>
            <input className="input" dir="ltr" inputMode="numeric" value={schoolCode} onChange={(e) => setSchoolCode(e.target.value)} required />
          </label>
          <label className="block text-sm text-slate-700">
            <span className="mb-1 block">توضیحات (اختیاری)</span>
            <textarea className="input min-h-24" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
          </label>
          <button type="submit" className="btn-primary w-full" disabled={busy}>{busy ? "در حال ارسال" : "ارسال به کارشناس فناوری منطقه"}</button>
          <Feedback message={msg} type={msgType} />
        </form>
      ) : null}
    </div>
  );
}
