import { requireUser } from "@/lib/auth";
import { json } from "@/lib/http";
import { ROLES } from "@/lib/constants";
import { connectDB } from "@/lib/db";
import { recordServerSample, serverMetricHistory, startServerSampler } from "@/lib/serverMetrics";

export async function GET(req) {
  const { error } = await requireUser([ROLES.admin]);
  if (error) return error;
  await connectDB();
  startServerSampler();
  const range = new URL(req.url).searchParams.get("range") || "24h";
  const current = await recordServerSample();
  const history = await serverMetricHistory(["1h", "24h", "7d"].includes(range) ? range : "24h");
  return json({
    current: {
      at: current.at,
      cpu: current.cpu,
      memoryUsed: current.memoryUsed,
      memoryTotal: current.memoryTotal,
      diskUsed: current.diskUsed,
      diskTotal: current.diskTotal,
      netIn: current.netIn || 0,
      netOut: current.netOut || 0,
    },
    history: history.map((row) => ({
      at: row.at,
      cpu: row.cpu,
      memoryUsed: row.memoryUsed,
      memoryTotal: row.memoryTotal,
      diskUsed: row.diskUsed,
      diskTotal: row.diskTotal,
      netIn: row.netIn || 0,
      netOut: row.netOut || 0,
    })),
  });
}
