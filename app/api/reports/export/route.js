import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { REPORT_STATS_ROLES } from "@/lib/constants";
import { workbookToBuffer } from "@/lib/excel";
import { buildReportsPayload } from "@/lib/reportsData";
import { reportsToSheets } from "@/lib/reportsExport";

export async function GET() {
  const { error } = await requireUser(REPORT_STATS_ROLES);
  if (error) return error;
  await connectDB();
  const data = await buildReportsPayload();
  const buf = workbookToBuffer(reportsToSheets(data));
  return new Response(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": "attachment; filename=reports.xlsx",
    },
  });
}
