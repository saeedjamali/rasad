import { requireUser } from "@/lib/auth";
import { ROLES } from "@/lib/constants";
import { connectDB } from "@/lib/db";
import { fail, json, readJson, clientIp } from "@/lib/http";
import { addAudit } from "@/lib/logging";
import { listManagerTickets, submitManagerTicket } from "@/lib/managerTickets";

export async function GET() {
  const { user, role, error } = await requireUser([ROLES.district_it, ROLES.admin]);
  if (error) return error;
  await connectDB();
  if (role === ROLES.district_it && !user.districtCode) return json({ list: [] });
  const list = await listManagerTickets(role === ROLES.admin ? "" : user.districtCode);
  return json({ list });
}

export async function POST(req) {
  await connectDB();
  const body = await readJson(req);
  const result = await submitManagerTicket(body);
  if (result.error) return fail(result.error);
  await addAudit(null, "manager_ticket_create", "ManagerTicket", result.item._id, {
    personnelCode: result.item.personnelCode,
    schoolCode: result.item.schoolCode,
    districtCode: result.item.districtCode,
  }, clientIp(req));
  return json({ ok: true });
}
