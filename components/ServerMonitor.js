"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { formatDateTime, toFaDigits } from "@/lib/dates";

const RANGES = [
  { id: "1h", label: "ساعت اخیر" },
  { id: "24h", label: "۲۴ ساعت" },
  { id: "7d", label: "۷ روز" },
];

function sizeFa(bytes) {
  const n = Number(bytes) || 0;
  const units = ["بایت", "کیلوبایت", "مگابایت", "گیگابایت", "ترابایت"];
  let value = n;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  const digits = index ? value.toFixed(1) : String(Math.round(value));
  return `${toFaDigits(digits)} ${units[index]}`;
}

function percent(used, total) {
  if (!total) return 0;
  return Math.max(0, Math.min(100, (Number(used) / Number(total)) * 100));
}

function Meter({ label, value, detail }) {
  const width = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums">{toFaDigits(width.toFixed(1))}٪</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100" dir="ltr">
        <div className="h-full rounded-full bg-[#0f3d5f]" style={{ width: `${width}%` }} />
      </div>
      <div className="mt-2 text-xs text-slate-500">{detail}</div>
    </div>
  );
}

function HistoryChart({ points }) {
  const width = 720;
  const height = 180;
  const pad = { l: 36, r: 12, t: 12, b: 28 };
  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const series = [
    { key: "cpu", color: "#0f3d5f", label: "پردازنده" },
    { key: "memory", color: "#0f766e", label: "حافظه" },
    { key: "disk", color: "#b45309", label: "دیسک" },
  ];
  const values = points.map((point) => ({
    at: new Date(point.at).getTime(),
    cpu: Number(point.cpu) || 0,
    memory: percent(point.memoryUsed, point.memoryTotal),
    disk: percent(point.diskUsed, point.diskTotal),
  }));
  const minAt = values[0]?.at || 0;
  const maxAt = values[values.length - 1]?.at || minAt + 1;
  const x = (at) => pad.l + ((at - minAt) / Math.max(1, maxAt - minAt)) * innerW;
  const y = (value) => pad.t + (1 - Math.max(0, Math.min(100, value)) / 100) * innerH;
  const path = (key) => values.map((point, index) => `${index ? "L" : "M"}${x(point.at)},${y(point[key])}`).join(" ");
  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-44" role="img" aria-label="نمودار مصرف منابع">
        {[0, 50, 100].map((mark) => (
          <g key={mark}>
            <line x1={pad.l} x2={width - pad.r} y1={y(mark)} y2={y(mark)} stroke="#e2e8f0" />
            <text x={pad.l - 6} y={y(mark) + 4} textAnchor="end" fontSize="11" fill="#64748b">
              {toFaDigits(mark)}
            </text>
          </g>
        ))}
        {series.map((item) => (
          <path key={item.key} d={path(item.key)} fill="none" stroke={item.color} strokeWidth="2" />
        ))}
        <text x={pad.l} y={height - 8} fontSize="11" fill="#64748b">{values[0] ? formatDateTime(values[0].at) : ""}</text>
        <text x={width - pad.r} y={height - 8} textAnchor="end" fontSize="11" fill="#64748b">{values.length ? formatDateTime(values[values.length - 1].at) : ""}</text>
      </svg>
      <div className="flex flex-wrap gap-3 text-xs text-slate-600">
        {series.map((item) => (
          <span key={item.key} className="inline-flex items-center gap-1.5">
            <span className="h-2 w-4 rounded-full" style={{ background: item.color }} />
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function BandwidthChart({ points }) {
  const width = 720;
  const height = 160;
  const pad = { l: 28, r: 12, t: 12, b: 28 };
  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const values = points.map((point) => ({
    at: new Date(point.at).getTime(),
    netIn: Number(point.netIn) || 0,
    netOut: Number(point.netOut) || 0,
  }));
  const peak = Math.max(1, ...values.flatMap((point) => [point.netIn, point.netOut]));
  const minAt = values[0]?.at || 0;
  const maxAt = values[values.length - 1]?.at || minAt + 1;
  const x = (at) => pad.l + ((at - minAt) / Math.max(1, maxAt - minAt)) * innerW;
  const y = (value) => pad.t + (1 - Math.max(0, value) / peak) * innerH;
  const path = (key) => values.map((point, index) => `${index ? "L" : "M"}${x(point.at)},${y(point[key])}`).join(" ");
  return (
    <div className="space-y-2">
      <div className="text-sm font-medium">تاریخچه پهنای باند</div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-40" role="img" aria-label="نمودار پهنای باند">
        <line x1={pad.l} x2={width - pad.r} y1={y(0)} y2={y(0)} stroke="#e2e8f0" />
        <line x1={pad.l} x2={width - pad.r} y1={y(peak)} y2={y(peak)} stroke="#e2e8f0" />
        <path d={path("netIn")} fill="none" stroke="#1d4ed8" strokeWidth="2" />
        <path d={path("netOut")} fill="none" stroke="#7c3aed" strokeWidth="2" />
        <text x={pad.l} y={height - 8} fontSize="11" fill="#64748b">{values[0] ? formatDateTime(values[0].at) : ""}</text>
        <text x={width - pad.r} y={height - 8} textAnchor="end" fontSize="11" fill="#64748b">{values.length ? formatDateTime(values[values.length - 1].at) : ""}</text>
      </svg>
      <div className="flex flex-wrap gap-3 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-4 rounded-full bg-blue-700" />دریافت</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-4 rounded-full bg-violet-600" />ارسال</span>
        <span>بیشینه این بازه: {sizeFa(peak)} در ثانیه</span>
      </div>
    </div>
  );
}

export default function ServerMonitor() {
  const [range, setRange] = useState("24h");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let stop = false;
    async function load() {
      try {
        const next = await api(`/api/logs/metrics?range=${range}`);
        if (!stop) {
          setData(next);
          setError("");
        }
      } catch (err) {
        if (!stop) setError(err.message || "خواندن وضعیت سرور ممکن نشد");
      }
    }
    load();
    const timer = setInterval(load, 30000);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [range]);

  const current = data?.current;
  return (
    <section className="card p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-bold">مصرف منابع سرور</h2>
          <p className="mt-1 text-xs text-slate-500">
            پردازنده، حافظه، دیسک و پهنای باند همین سرور. هر دقیقه یک نمونه ذخیره می‌شود و تا ۱۴ روز می‌ماند. پهنای باند فقط جمع بایت دریافتی و ارسالی است، نه محتوای ترافیک.
            {current?.at ? ` آخرین نمونه: ${formatDateTime(current.at)}` : ""}
          </p>
        </div>
        <div className="flex gap-2">
          {RANGES.map((item) => (
            <button key={item.id} type="button" className={range === item.id ? "btn-primary" : "btn-outline"} onClick={() => setRange(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {current ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <Meter label="پردازنده" value={current.cpu} detail="درصد استفاده در لحظه نمونه‌گیری" />
          <Meter
            label="حافظه"
            value={percent(current.memoryUsed, current.memoryTotal)}
            detail={`${sizeFa(current.memoryUsed)} از ${sizeFa(current.memoryTotal)}`}
          />
          <Meter
            label="دیسک"
            value={percent(current.diskUsed, current.diskTotal)}
            detail={current.diskTotal ? `${sizeFa(current.diskUsed)} از ${sizeFa(current.diskTotal)}` : "حجم دیسک خوانده نشد"}
          />
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="text-sm font-medium">پهنای باند</div>
            <div className="mt-2 text-xs text-slate-600">دریافت: {sizeFa(current.netIn || 0)} در ثانیه</div>
            <div className="mt-1 text-xs text-slate-600">ارسال: {sizeFa(current.netOut || 0)} در ثانیه</div>
            <div className="mt-2 text-xs text-slate-500">میانگین از نمونه قبلی، حدود یک دقیقه</div>
          </div>
        </div>
      ) : !error ? (
        <p className="text-sm text-slate-500">در حال خواندن وضعیت سرور...</p>
      ) : null}
      {data?.history?.length > 1 ? (
        <>
          <HistoryChart points={data.history} />
          <BandwidthChart points={data.history} />
        </>
      ) : data ? <p className="text-sm text-slate-500">برای این بازه هنوز بیش از یک نمونه ثبت نشده است. تاریخچه با ماندن سامانه روی سرور کامل می‌شود. نرخ شبکه از نمونه دوم به بعد معنی دارد.</p> : null}
    </section>
  );
}
