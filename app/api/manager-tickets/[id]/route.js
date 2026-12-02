import { requireUser } from "@/lib/auth";
import { ROLES } from "@/lib/constants";
import { connectDB } from "@/lib/db";
import { fail, json, readJson, clientIp } from "@/lib/http";
import { addAudit } from "@/lib/logging";
import { reviewManagerTicket } from "@/lib/managerTickets";

export async function POST(req, { params }) {
  const { user, session, role, error } = await requireUser([ROLES.district_it, ROLES.admin]);
  if (error) return error;
  await connectDB();
  const { id } = await params;
  const body = await readJson(req);
  const result = await reviewManagerTicket({
    id,
    action: body.action,
    reviewer: { id: user._id, districtCode: role === ROLES.admin ? "" : user.districtCode },
  });
  if (result.error) return fail(result.error);
  await addAudit(session, "manager_ticket_review", "ManagerTicket", id, { action: body.action, smsOk: result.smsOk }, clientIp(req));
  return json({ ok: true, smsOk: result.smsOk !== false, message: result.smsMessage || "" });
}
