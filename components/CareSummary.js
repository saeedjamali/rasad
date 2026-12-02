"use client";

import { useEffect, useMemo, useState } from "react";
import { toFaDigits } from "@/lib/dates";

function useCount(value, { duration = 1200, decimals = 0, delay = 0 } = {}) {
  const target = Number(value || 0);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !Number.isFinite(target)) {
      setShown(target);
      return;
    }
    let frame = 0;
    const timer = window.setTimeout(() => {
      const start = performance.now();
      const step = (now) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - (1 - t) ** 3;
        const factor = 10 ** decimals;
        setShown(Math.round(target * eased * factor) / factor);
        if (t < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    }, delay);
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [target, duration, decimals, delay]);
  return shown;
}

function useReveal(delay = 0) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setOn(true);
      return;
    }
    const timer = window.setTimeout(() => setOn(true), delay);
    return () => window.clearTimeout(timer);
  }, [delay]);
  return on;
}

export function CountUp({ value, decimals = 0, delay = 0 }) {
  const shown = useCount(value, { decimals, delay });
  const text = decimals ? Number(shown).toFixed(decimals) : Math.round(shown);
  return toFaDigits(text);
}

function pct(value) {
  return toFaDigits(Number(value || 0).toFixed(1));
}

function fa(value) {
  return toFaDigits(value ?? "—");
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

function SummaryPair({ title, waitingLabel, waiting, doneLabel, done, active, onClick, delay = 0, lists = true }) {
  const total = Number(waiting || 0) + Number(done || 0);
  const waitingWidth = total ? (Number(waiting || 0) / total) * 100 : 0;
  const doneWidth = total ? (Number(done || 0) / total) * 100 : 0;
  const reveal = useReveal(delay);
  const Tag = lists ? "button" : "div";
  return (
    <Tag type={lists ? "button" : undefined} onClick={lists ? onClick : undefined} className={`card w-full space-y-2 p-3 text-right ${active ? "ring-2 ring-[#0f3d5f]" : ""}`}>
      <div className="text-xs font-medium text-slate-500">{title}</div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className="text-[11px] leading-5 text-red-800">{waitingLabel}</div>
          <div className="text-2xl font-bold tabular-nums"><CountUp value={waiting} delay={delay} /></div>
        </div>
        <div>
          <div className="text-[11px] leading-5 text-teal-800">{doneLabel}</div>
          <div className="text-2xl font-bold tabular-nums"><CountUp value={done} delay={delay} /></div>
        </div>
      </div>
      <div className="flex h-2 overflow-hidden rounded-full bg-slate-100" dir="ltr">
        <div className="bg-red-500 transition-[width] duration-1000 ease-out" style={{ width: reveal ? `${waitingWidth}%` : "0%" }} />
        <div className="bg-teal-600 transition-[width] duration-1000 ease-out" style={{ width: reveal ? `${doneWidth}%` : "0%" }} />
      </div>
      {lists ? <div className="text-[11px] text-slate-400">{active ? "بستن فهرست" : "نمایش فهرست"}</div> : null}
    </Tag>
  );
}

const SUMMARY_LISTS = {
  class: ["کلاس‌های مشمول تعطیلی", "کلاس‌های تعطیل"],
  school: ["مدارس مشمول تعطیلی", "مدارس تعطیل"],
  district: ["مناطق مشمول تعطیلی", "مناطق تعطیل"],
};

export function SummaryBlock({ title, report, care, total, regionWaiting, regionDone, dayKey, parts, lists = true }) {
  const [open, setOpen] = useState("");
  const showClass = parts?.class !== false;
  const showSchool = parts?.school !== false;
  const showRegion = parts?.region !== false;
  const showStudents = parts?.students !== false;
  const percent = total ? (Number(care || 0) / Number(total)) * 100 : 0;
  const reveal = useReveal(240);
  const breakdown = lists && open ? summaryBreakdown(report, open) : null;
  function choose(kind) { setOpen(open === kind ? "" : kind); }
  return (
    <div className="space-y-2">
      <div className="text-sm font-bold">{title}</div>
      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-3">
        {showClass ? <SummaryPair title="کلاس" waitingLabel="مشمول تعطیلی (در انتظار تایید منطقه)" waiting={report.warningClasses} doneLabel="تعطیل (تایید منطقه)" done={report.confirmedClasses} active={open === "class"} onClick={() => choose("class")} lists={lists} /> : null}
        {showSchool ? <SummaryPair title="مدرسه" waitingLabel="مشمول تعطیلی (در انتظار تایید منطقه)" waiting={report.warningSchools} doneLabel="تعطیل (تایید منطقه)" done={report.confirmedSchools} active={open === "school"} onClick={() => choose("school")} delay={80} lists={lists} /> : null}
        {showRegion ? <SummaryPair title="منطقه" waitingLabel="مشمول تعطیلی (فاقد تایید استان)" waiting={regionWaiting} doneLabel="تعطیل (تایید استان)" done={regionDone} active={open === "district"} onClick={() => choose("district")} delay={160} lists={lists} /> : null}
        {showStudents ? <div className="card p-3 space-y-2">
          <div className="text-xs font-medium text-slate-500">دانش‌آموز</div>
          <div className="text-[11px] text-slate-500">دانش‌آموز نیازمند مراقبت</div>
          <div className="text-2xl font-bold tabular-nums"><CountUp value={care} delay={240} /> <span className="text-sm font-medium text-slate-500">از <CountUp value={total} delay={240} /></span></div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100" dir="ltr">
            <div className="h-full bg-[#0f3d5f] transition-[width] duration-1000 ease-out" style={{ width: reveal ? `${Math.min(100, percent)}%` : "0%" }} />
          </div>
          <div className="text-xs text-slate-500 tabular-nums"><CountUp value={percent} decimals={1} delay={240} />٪ از کل دانش‌آموزان</div>
        </div> : null}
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