import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fail, json, clientIp } from "@/lib/http";
import { addAudit } from "@/lib/logging";
import { mapUserRow, sheetToJsonByName, workbookFromBuffer } from "@/lib/excel";
import { normalizeMobile } from "@/lib/usersync";
import { parseSchoolCodes } from "@/lib/orgUnits";
import { ROLES } from "@/lib/constants";
import User from "@/models/User";
import { applyUserRegion } from "@/lib/regions";

export async function POST(req) {
  const { session, error } = await requireUser([ROLES.admin]);
  if (error) return error;
  await connectDB();
  const form = await req.formData();
  const file = form.get("file");
  if (!file || typeof file === "string") return fail("فایل اکسل ارسال نشده");
  const rows = sheetToJsonByName(workbookFromBuffer(Buffer.from(await file.arrayBuffer())), ["کاربران", "users"]);
  let created = 0;
  let updated = 0;
  const errors = [];
  const grouped = new Map();
  for (let i = 0; i < rows.length; i++) {
    const data = mapUserRow(rows[i]);
    data.mobile = normalizeMobile(data.mobile);
    if (!data.mobile || !data.personnelCode) {
      errors.push(`ردیف ${i + 2}: شماره همراه یا کد پرسنلی خالی است`);
      continue;
    }
    const codes = parseSchoolCodes(data.schoolCode);
    const prev = grouped.get(data.mobile);
    if (!prev) {
      grouped.set(data.mobile, { ...data, schoolCodes: codes, row: i + 2 });
      continue;
    }
    prev.schoolCodes = [...new Set([...(prev.schoolCodes || []), ...codes])];
    prev.roles = [...new Set([...(prev.roles || []), ...(data.roles || [])])];
    if (data.fullName) prev.fullName = data.fullName;
    if (data.personnelCode) prev.personnelCode = data.personnelCode;
    if (data.districtCode) prev.districtCode = data.districtCode;
    if (data.districtName) prev.districtName = data.districtName;
    if (data.provinceCode) prev.provinceCode = data.provinceCode;
    if (data.password) prev.password = data.password;
  }
  const districtRoles = [ROLES.district_transfer, ROLES.district_it, ROLES.district_head];
  for (const data of grouped.values()) {
    try {
      if ((data.roles || []).some((role) => districtRoles.includes(role)) && !String(data.districtCode || "").trim()) {
        throw new Error("برای نقش منطقه‌ای کد منطقه لازم است");
      }
      if ((data.roles || []).includes(ROLES.org_unit_manager) && !(data.schoolCodes || []).length) {
        throw new Error("برای مدیر واحد سازمانی حداقل یک کد واحد سازمانی لازم است");
      }
      await applyUserRegion(data);
      const existing = await User.findOne({
        $or: [{ mobile: data.mobile }, { personnelCode: data.personnelCode }],
      });
      const schoolCodes = [
        ...new Set([...(existing?.schoolCodes || []), ...(data.schoolCodes || [])]),
      ];
      const payload = {
        mobile: data.mobile,
        personnelCode: data.personnelCode,
        fullName: data.fullName,
        roles: data.roles,
        districtCode: data.districtCode,
        provinceCode: data.provinceCode || "17",
        schoolCodes,
        isActive: data.isActive !== false,
        isLocked: !!data.isLocked,
      };
      if (data.password) payload.passwordHash = await bcrypt.hash(data.password, 10);
      if (existing) {
        if (existing.mobile !== data.mobile) {
          const taken = await User.findOne({
            mobile: data.mobile,
            _id: { $ne: existing._id },
          });
          if (taken) throw new Error("شماره همراه تکراری");
        }
        existing.set(payload);
        await existing.save();
        updated += 1;
      } else {
        await User.create(payload);
        created += 1;
      }
    } catch (e) {
      errors.push(`ردیف ${data.row}: ${e.message}`);
    }
  }
  await addAudit(session, "user_import", "User", "", { created, updated }, clientIp(req));
  return json({ created, updated, errors });
}
