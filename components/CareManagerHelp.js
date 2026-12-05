"use client";

import { toFaDigits } from "@/lib/dates";
import { formatDayTitle } from "@/lib/careRules";

function fa(value) {
  return toFaDigits(value ?? "—");
}

const CALENDAR_MARKS = [
  { color: "bg-teal-600", label: "فرم ثبت شده" },
  { color: "bg-red-500", label: "کلاس مشمول تعطیلی (در انتظار تایید منطقه)" },
  { color: "bg-amber-500", label: "کلاس تعطیل (تایید منطقه)" },
  { color: "bg-violet-500", label: "تعطیل رسمی (جمعه یا اعلام مدیر سیستم، به تفکیک نوبت)" },
  { color: "bg-rose-500", label: "تعطیلی تاییدشده توسط رئیس اداره (به تفکیک نوبت)" },
];

export function CareCalendarLegend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
      {CALENDAR_MARKS.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5">
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${item.color}`} />
          {item.label}
        </span>
      ))}
    </div>
  );
}

export function CareGuide({ morningDeadline = "10:00", afternoonDeadline = "14:00", title = "راهنمای ثبت فرم" }) {
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 space-y-2">
      <div className="font-bold">{title}</div>
      <ul className="space-y-1.5 list-inside list-disc">
        <li>هر فرم فقط در همان روز قابل ثبت و ویرایش است.</li>
        <li>جمعه تعطیل است و نیازی به ثبت فرم نیست. روز و نوبتی که مدیر سیستم تعطیل رسمی اعلام کند هم ثبت نمی‌خواهد.</li>
        <li>برای ثبت هر روز باید همان روز را در تقویم انتخاب کنید. روزهای دیگر قابل ثبت نیستند.</li>
        <li>نوبت صبح تا ساعت {fa(morningDeadline)} و نوبت عصر تا ساعت {fa(afternoonDeadline)} باز است. بعد از این ساعت، ثبت همان نوبت بسته می‌شود.</li>
      </ul>
      <CareCalendarLegend />
    </div>
  );
}

export function CareWeekReport({ week = [] }) {
  return (
    <div className="space-y-2">
      <div className="text-sm font-bold">گزارش هفتگی ثبت و تایید</div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-right text-slate-500">
              <th className="p-2">روز</th>
              <th className="p-2">ثبت صبح</th>
              <th className="p-2">ثبت عصر</th>
              <th className="p-2">کلاس تاییدشده</th>
              <th className="p-2">مدرسه تاییدشده</th>
            </tr>
          </thead>
          <tbody>
            {week.map((row) => (
              <tr key={row.dayKey} className="border-t">
                <td className="p-2">{fa(formatDayTitle(row.dayKey))}</td>
                <td className="p-2">{fa(row.morningSaved)} از {fa(row.schools)}</td>
                <td className="p-2">{fa(row.afternoonSaved)} از {fa(row.schools)}</td>
                <td className="p-2">{fa(row.confirmedClasses)}</td>
                <td className="p-2">{fa(row.confirmedSchools)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!week.length ? <p className="text-sm text-slate-500">برای این هفته موردی ثبت نشده است.</p> : null}
    </div>
  );
}
