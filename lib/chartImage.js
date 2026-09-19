"use client";

import { toFaDigits } from "@/lib/dates";

const FONT = "Tahoma, 'Segoe UI', sans-serif";
const RATIO = 2;

function percentText(count, total) {
  if (!total) return `${toFaDigits(0)}٪`;
  const p = Math.round((count / total) * 1000) / 10;
  const text = Number.isInteger(p) ? String(p) : p.toFixed(1);
  return `${toFaDigits(text)}٪`;
}

function seriesValue(item, seriesKey) {
  if (item?.counts && seriesKey in item.counts) return item.counts[seriesKey] || 0;
  if (seriesKey === "count") return item?.count || 0;
  return item?.[seriesKey] || 0;
}

function fitText(ctx, text, maxWidth) {
  const value = String(text || "");
  if (ctx.measureText(value).width <= maxWidth) return value;
  let cut = value;
  while (cut.length && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return cut ? `${cut}…` : "…";
}

function fillRoundRect(ctx, x, y, w, h, r) {
  if (typeof ctx.roundRect === "function") {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
    return;
  }
  ctx.fillRect(x, y, w, h);
}

function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * RATIO));
  canvas.height = Math.max(1, Math.round(height * RATIO));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("بوم تصویر در دسترس نیست");
  ctx.scale(RATIO, RATIO);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.direction = "rtl";
  ctx.textAlign = "right";
  ctx.textBaseline = "alphabetic";
  return { canvas, ctx };
}

function drawHeader(ctx, width, title) {
  ctx.fillStyle = "#64748b";
  ctx.font = `500 13px ${FONT}`;
  ctx.fillText("گزارش رصد", width - 28, 32);
  ctx.fillStyle = "#0f3d5f";
  ctx.font = `700 20px ${FONT}`;
  ctx.fillText(title || "نمودار", width - 28, 60);
  ctx.strokeStyle = "#0f3d5f";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(28, 76);
  ctx.lineTo(width - 28, 76);
  ctx.stroke();
  return 96;
}

function triggerDownload(canvas, filename) {
  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png");
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function collapseItems(items, maxItems) {
  const source = items || [];
  if (!maxItems || source.length <= maxItems) return source;
  return [
    ...source.slice(0, maxItems),
    {
      key: "__other",
      label: "سایر",
      count: source.slice(maxItems).reduce((n, x) => n + (x.count || 0), 0),
      color: "#94a3b8",
    },
  ];
}

function drawEmpty(title, message) {
  const width = 720;
  const height = 220;
  const { canvas, ctx } = makeCanvas(width, height);
  drawHeader(ctx, width, title);
  ctx.fillStyle = "#64748b";
  ctx.font = `400 14px ${FONT}`;
  ctx.fillText(message || "موردی برای نمایش وجود ندارد.", width - 28, 130);
  return canvas;
}

function drawHBars({ title, subtitle, items, total, maxItems }) {
  const rows = collapseItems(items, maxItems);
  if (!rows.length) return drawEmpty(title);
  const width = 880;
  const rowH = 46;
  const top = 96 + (subtitle ? 28 : 0);
  const height = top + rows.length * rowH + 28;
  const { canvas, ctx } = makeCanvas(width, height);
  drawHeader(ctx, width, title);
  if (subtitle) {
    ctx.fillStyle = "#475569";
    ctx.font = `400 13px ${FONT}`;
    ctx.fillText(subtitle, width - 28, 100);
  }
  const max = Math.max(...rows.map((x) => x.count || 0), 1);
  const barLeft = 28;
  const barRight = width - 28;
  const barWidth = barRight - barLeft;
  rows.forEach((item, i) => {
    const y = top + i * rowH;
    const count = item.count || 0;
    ctx.fillStyle = "#1e293b";
    ctx.font = `400 13px ${FONT}`;
    ctx.fillText(fitText(ctx, item.label, barWidth - 120), barRight, y + 14);
    ctx.fillStyle = "#475569";
    ctx.font = `400 12px ${FONT}`;
    ctx.fillText(`${toFaDigits(count)} (${percentText(count, total)})`, barLeft + 120, y + 14);
    ctx.fillStyle = "#f1f5f9";
    fillRoundRect(ctx, barLeft, y + 22, barWidth, 10, 6);
    const w = (count / max) * barWidth;
    if (w > 0) {
      ctx.fillStyle = item.color || "#0f3d5f";
      fillRoundRect(ctx, barRight - w, y + 22, w, 10, 6);
    }
  });
  return canvas;
}

function drawStacked({ title, items, series }) {
  const rows = items || [];
  const seriesList = series?.length ? series : [{ key: "count", label: "تعداد", color: "#0f3d5f" }];
  const hasData = rows.some((item) => seriesList.some((s) => seriesValue(item, s.key) > 0));
  if (!hasData) return drawEmpty(title, "در این بازه موردی ثبت نشده است.");

  const barW = rows.length > 20 ? 18 : 28;
  const gap = 6;
  const chartW = Math.max(720, rows.length * (barW + gap) + 80);
  const width = chartW + 56;
  const chartH = 220;
  const legendH = 54;
  const height = 96 + legendH + chartH + 56;
  const { canvas, ctx } = makeCanvas(width, height);
  drawHeader(ctx, width, title);

  ctx.textAlign = "right";
  let legendX = width - 28;
  let legendY = 104;
  seriesList.forEach((s) => {
    const label = s.label || s.key;
    ctx.font = `400 12px ${FONT}`;
    const tw = ctx.measureText(label).width + 22;
    if (legendX - tw < 28) {
      legendX = width - 28;
      legendY += 20;
    }
    ctx.fillStyle = s.color || "#0f3d5f";
    ctx.fillRect(legendX - 10, legendY - 10, 10, 10);
    ctx.fillStyle = "#475569";
    ctx.fillText(label, legendX - 16, legendY);
    legendX -= tw + 12;
  });

  const max = Math.max(
    ...rows.map((item) => seriesList.reduce((n, s) => n + seriesValue(item, s.key), 0)),
    1
  );
  const baseY = 96 + legendH + chartH;
  const startX = 36;
  ctx.textAlign = "center";
  ctx.direction = "ltr";
  rows.forEach((item, i) => {
    const x = startX + i * (barW + gap);
    const stacked = seriesList.reduce((n, s) => n + seriesValue(item, s.key), 0);
    const colH = stacked ? (stacked / max) * (chartH - 24) : 0;
    ctx.fillStyle = "#f1f5f9";
    ctx.fillRect(x, baseY - (chartH - 24), barW, chartH - 24);
    let y = baseY;
    [...seriesList].reverse().forEach((s) => {
      const v = seriesValue(item, s.key);
      if (!v || !stacked) return;
      const h = (v / stacked) * colH;
      y -= h;
      ctx.fillStyle = s.color || "#0f3d5f";
      ctx.fillRect(x, y, barW, h);
    });
    ctx.fillStyle = "#64748b";
    ctx.font = `400 11px ${FONT}`;
    if (stacked) ctx.fillText(toFaDigits(stacked), x + barW / 2, baseY - (chartH - 24) - 6);
    ctx.save();
    ctx.translate(x + barW / 2, baseY + 16);
    ctx.direction = "rtl";
    ctx.fillText(fitText(ctx, item.shortLabel || item.label, 52), 0, 0);
    ctx.restore();
  });
  return canvas;
}

function drawDonut({ title, slices, total }) {
  const rows = (slices || []).filter((s) => s.count > 0);
  if (!rows.length) return drawEmpty(title, "هنوز پرونده‌ای به بررسی نهایی نرسیده است.");
  const sum = total || rows.reduce((n, s) => n + (s.count || 0), 0) || 1;
  const width = 720;
  const height = 320;
  const { canvas, ctx } = makeCanvas(width, height);
  drawHeader(ctx, width, title);

  const cx = 150;
  const cy = 200;
  const r = 62;
  const line = 22;
  ctx.lineWidth = line;
  ctx.strokeStyle = "#e2e8f0";
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  let start = -Math.PI / 2;
  rows.forEach((s) => {
    const slice = ((s.count || 0) / sum) * Math.PI * 2;
    ctx.strokeStyle = s.color || "#0f3d5f";
    ctx.beginPath();
    ctx.arc(cx, cy, r, start, start + slice);
    ctx.stroke();
    start += slice;
  });

  ctx.textAlign = "right";
  ctx.direction = "rtl";
  rows.forEach((s, i) => {
    const y = 150 + i * 32;
    ctx.fillStyle = s.color || "#0f3d5f";
    ctx.beginPath();
    ctx.arc(width - 36, y - 5, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1e293b";
    ctx.font = `400 14px ${FONT}`;
    ctx.fillText(
      `${s.label}  ${toFaDigits(s.count || 0)} (${percentText(s.count || 0, sum)})`,
      width - 52,
      y
    );
  });
  return canvas;
}

export async function downloadChartPng(spec) {
  if (!spec?.filename) throw new Error("نام فایل تصویر مشخص نیست");
  const type = spec.type;
  const canvas =
    type === "stacked"
      ? drawStacked(spec)
      : type === "donut"
        ? drawDonut(spec)
        : drawHBars(spec);
  triggerDownload(canvas, spec.filename);
}

export async function downloadChartsPng(items) {
  for (const item of items || []) {
    await downloadChartPng(item);
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}
