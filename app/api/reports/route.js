import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { json } from "@/lib/http";
import { REPORT_STATS_ROLES } from "@/lib/constants";
import { buildReportsPayload } from "@/lib/reportsData";

export async function GET() {
  const { error } = await requireUser(REPORT_STATS_ROLES);
  if (error) return error;
  await connectDB();
  return json(await buildReportsPayload());
}
