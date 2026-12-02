import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fail, json, readJson, clientIp } from "@/lib/http";
import { addAudit } from "@/lib/logging";
import { normalizeMobile } from "@/lib/usersync";
import { ROLES } from "@/lib/constants";
import User from "@/models/User";
import Applicant from "@/models/Applicant";
import { applyUserRegion } from "@/lib/regions";
import { districtUserFilter, districtUserScope, parseSchoolCodes, prepareDistrictUser } from "@/lib/orgUnits";

export async function PUT(req, { params }) {
  const { user: actor, session, role, error } = await requireUser();
  if (error) return error;
  await connectDB();
  const scope = await districtUserScope(actor, role);
  if (!scope.ok) return fail("دسترسی مجاز نیست", 403);
  const { id } = await params;
  const body = await readJson(req);
  const user = await User.findById(id);
  if (!user) return fail("یافت نشد", 404);
  if (body.resetPassword) {
    if (scope.mode === "district") {
      const visible = await User.exists({ _id: user._id, ...(await districtUserFilter(scope.districtCode)) });
      if (!visible) return fail("این کاربر خارج از منطقه شماست", 403);
    }
    const password = String(user.personnelCode || "").trim();
    if (!password) return fail("کد پرسنلی برای ریست رمز وجود ندارد");
    user.passwordHash = await bcrypt.hash(password, 10);
    await user.save();
    await addAudit(session, "user_password_reset", "User", user._id, {}, clientIp(req));
    return json({ ok: true });
  }
  if (scope.mode === "district") {
    const visible = await User.exists({ _id: user._id, ...(await districtUserFilter(scope.districtCode)) });
    if (!visible) return fail("این کاربر خارج از منطقه شماست", 403);
    const prepared = await prepareDistrictUser(
      {
        roles: body.roles || user.roles,
        schoolCodes: body.schoolCodes != null ? body.schoolCodes : user.schoolCodes,
      },
      scope.districtCode
    );
    if (prepared.error) return fail(prepared.error);
    body.roles = prepared.roles;
    body.schoolCodes = prepared.schoolCodes;
    body.districtCode = prepared.districtCode;
  }
  await applyUserRegion(body);
  if (scope.mode === "district") body.districtCode = scope.districtCode;
  if (body.mobile) {
    const mobile = normalizeMobile(body.mobile);
    const taken = await User.findOne({ mobile, _id: { $ne: user._id } });
    if (taken) return fail("شماره همراه تکراری است");
    user.mobile = mobile;
    await Applicant.updateMany(
      { personnelCode: user.personnelCode },
      { $set: { mobile } }
    );
  }
  if (body.personnelCode && body.personnelCode !== user.personnelCode) {
    const taken = await User.findOne({
      personnelCode: body.personnelCode,
      _id: { $ne: user._id },
    });
    if (taken) return fail("کد پرسنلی تکراری است");
    user.personnelCode = body.personnelCode;
  }
  if (body.fullName != null) user.fullName = body.fullName;
  if (body.roles) user.roles = body.roles;
  if (body.districtCode != null) user.districtCode = body.districtCode;
  if (body.provinceCode != null) user.provinceCode = body.provinceCode;
  if (body.schoolCodes != null) user.schoolCodes = parseSchoolCodes(body.schoolCodes);
  if (body.isActive != null) user.isActive = body.isActive;
  if (body.isLocked != null) user.isLocked = body.isLocked;
  if (body.password) user.passwordHash = await bcrypt.hash(body.password, 10);
  await user.save();
  await addAudit(session, "user_update", "User", user._id, body, clientIp(req));
  return json({ item: { ...user.toObject(), passwordHash: undefined } });
}

export async function DELETE(_req, { params }) {
  const { session, role, error } = await requireUser();
  if (error) return error;
  if (role !== ROLES.admin) return fail("حذف کاربر فقط برای مدیر سیستم مجاز است", 403);
  await connectDB();
  const { id } = await params;
  await User.findByIdAndDelete(id);
  await addAudit(session, "user_delete", "User", id, {}, "");
  return json({ ok: true });
}
