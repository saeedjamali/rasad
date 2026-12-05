import os from "os";
import fs from "fs/promises";
import { execFile } from "child_process";
import { promisify } from "util";
import { connectDB } from "@/lib/db";
import ServerMetric from "@/models/ServerMetric";

const execFileAsync = promisify(execFile);

const SAMPLE_MS = 60 * 1000;
const KEEP_MS = 14 * 24 * 60 * 60 * 1000;

function cpuTimes() {
  return os.cpus().map((cpu) => ({ ...cpu.times }));
}

function cpuPercent(before, after) {
  let idle = 0;
  let total = 0;
  const count = Math.min(before.length, after.length);
  for (let i = 0; i < count; i += 1) {
    const keys = new Set([...Object.keys(before[i]), ...Object.keys(after[i])]);
    let start = 0;
    let end = 0;
    for (const key of keys) {
      start += Number(before[i][key] || 0);
      end += Number(after[i][key] || 0);
    }
    idle += Number(after[i].idle || 0) - Number(before[i].idle || 0);
    total += end - start;
  }
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((1 - idle / total) * 1000) / 10));
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function networkTotals() {
  if (process.platform === "win32") {
    const { stdout } = await execFileAsync("netstat", ["-e"], { timeout: 8000, windowsHide: true });
    const line = stdout.split(/\r?\n/).find((row) => /^\s*Bytes\s+/i.test(row));
    const nums = String(line || "").trim().split(/\s+/).slice(1).map(Number);
    if (!Number.isFinite(nums[0]) || !Number.isFinite(nums[1])) return null;
    return { rx: nums[0], tx: nums[1] };
  }
  const text = await fs.readFile("/proc/net/dev", "utf8");
  let rx = 0;
  let tx = 0;
  for (const line of text.split("\n").slice(2)) {
    const [iface, rest] = line.split(":");
    if (!rest || /^\s*lo\s*$/.test(iface)) continue;
    const parts = rest.trim().split(/\s+/);
    rx += Number(parts[0]) || 0;
    tx += Number(parts[8]) || 0;
  }
  return { rx, tx };
}

function networkRates(totals) {
  const now = Date.now();
  const prev = globalThis.__rasadNetSample;
  if (totals) globalThis.__rasadNetSample = { at: now, ...totals };
  if (!prev || !totals || now <= prev.at || totals.rx < prev.rx || totals.tx < prev.tx) {
    return { netIn: 0, netOut: 0 };
  }
  const seconds = (now - prev.at) / 1000;
  return {
    netIn: (totals.rx - prev.rx) / seconds,
    netOut: (totals.tx - prev.tx) / seconds,
  };
}

export async function readServerLoad() {
  const before = cpuTimes();
  await wait(250);
  const after = cpuTimes();
  const memoryTotal = os.totalmem();
  const memoryUsed = Math.max(0, memoryTotal - os.freemem());
  let diskTotal = 0;
  let diskUsed = 0;
  try {
    const stat = await fs.statfs(process.cwd());
    diskTotal = Number(stat.blocks) * Number(stat.bsize);
    const free = Number(stat.bavail) * Number(stat.bsize);
    diskUsed = Math.max(0, diskTotal - free);
  } catch {
    diskTotal = 0;
    diskUsed = 0;
  }
  let netIn = 0;
  let netOut = 0;
  try {
    const rates = networkRates(await networkTotals());
    netIn = rates.netIn;
    netOut = rates.netOut;
  } catch {
    netIn = 0;
    netOut = 0;
  }
  return {
    at: new Date(),
    cpu: cpuPercent(before, after),
    memoryUsed,
    memoryTotal,
    diskUsed,
    diskTotal,
    netIn,
    netOut,
  };
}

async function pruneOld(now) {
  await ServerMetric.deleteMany({ at: { $lt: new Date(now.getTime() - KEEP_MS) } });
}

export async function recordServerSample() {
  await connectDB();
  const latest = await ServerMetric.findOne().sort({ at: -1 }).lean();
  const now = Date.now();
  if (latest && now - new Date(latest.at).getTime() < SAMPLE_MS - 5000) {
    return latest;
  }
  const sample = await readServerLoad();
  await ServerMetric.create(sample);
  if (!latest || now - new Date(latest.at).getTime() > 60 * SAMPLE_MS) {
    await pruneOld(sample.at);
  }
  return sample;
}

export function startServerSampler() {
  if (globalThis.__rasadServerSampler) return;
  globalThis.__rasadServerSampler = setInterval(() => {
    recordServerSample().catch(() => {});
  }, SAMPLE_MS);
  if (typeof globalThis.__rasadServerSampler.unref === "function") {
    globalThis.__rasadServerSampler.unref();
  }
}

function bucketSeries(rows, maxPoints) {
  if (rows.length <= maxPoints) return rows;
  const size = Math.ceil(rows.length / maxPoints);
  const out = [];
  for (let i = 0; i < rows.length; i += size) {
    const slice = rows.slice(i, i + size);
    const avg = (key) => slice.reduce((sum, row) => sum + Number(row[key] || 0), 0) / slice.length;
    out.push({
      at: slice[slice.length - 1].at,
      cpu: Math.round(avg("cpu") * 10) / 10,
      memoryUsed: avg("memoryUsed"),
      memoryTotal: avg("memoryTotal"),
      diskUsed: avg("diskUsed"),
      diskTotal: avg("diskTotal"),
      netIn: avg("netIn"),
      netOut: avg("netOut"),
    });
  }
  return out;
}

export async function serverMetricHistory(range) {
  const hours = range === "7d" ? 24 * 7 : range === "24h" ? 24 : 1;
  const since = new Date(Date.now() - hours * 60 * 60 * 1000);
  const rows = await ServerMetric.find({ at: { $gte: since } }).sort({ at: 1 }).lean();
  return bucketSeries(rows, range === "1h" ? 60 : 120);
}
