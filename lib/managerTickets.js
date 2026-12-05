import bcrypt from "bcryptjs";
import { ROLES } from "./constants";
import { toEnglishDigits, validateMobile, validatePersonnelCode } from "./identity";
import { toFaDigits } from "./dates";
import { applyUserRegion } from "./regions";
import { getSettings } from "./settings";
import { sendSms } from "./sms";
import ManagerTicket from "@/models/ManagerTicket";
import OrgUnit from "@/models/OrgUnit";
import Personnel from "@/models/Personnel";
import User from "@/models/User";

function personName(person) {
  return [person?.firstName, person?.lastName].filter(Boolean).join(" ");
}

function maskMobile(mobile) {
  const value = String(mobile || "");
  if (value.length < 6) return value;
  return `${value.slice(0, 4)}${"*".repeat(value.length - 6)}${value.slice(-2)}`;
}

async function findOrgUnit(schoolCode) {
  const settings = await getSettings();
  const year = settings.activeAcademicYear || "";
  const code = String(schoolCode || "").trim();
  let unit = year ? await OrgUnit.findOne({ schoolCode: code, academicYear: year }).lean() : null;
  if (!unit) unit = await OrgUnit.findOne({ schoolCode: code }).sort({ academicYear: -1 }).lean();
  return unit;
}

export async function submitManagerTicket({ personnelCode, mobile, schoolCode, note }) {
  const settings = await getSettings();
  if (settings.showManagerLoginTicket === false) return { error: "ثبت این درخواست در حال حاضر بسته است." };
  const person = validatePersonnelCode(personnelCode);
  if (!person.ok) return { error: person.message };
  const phone = validateMobile(mobile);
  if (!phone.ok) return { error: phone.message };
  const school = toEnglishDigits(schoolCode).replace(/\s+/g, "").trim();
  if (!/^[0-9A-Za-z]{3,20}$/.test(school)) return { error: "کد واحد سازمانی را درست وارد کنید." };
  const unit = await findOrgUnit(school);
  if (!unit?.districtCode) return { error: "کد واحد سازمانی در اطلاعات واحدهای سازمانی پیدا نشد." };
  const existingUser = await User.findOne({ $or: [{ mobile: phone.value }, { personnelCode: person.value }] }).lean();
  if (existingUser) return { error: `برای این کد پرسنلی یا شماره همراه، کاربر از قبل وجود دارد. با شماره ${toFaDigits(maskMobile(existingUser.mobile))} وارد شوید.` };
  const pending = await ManagerTicket.findOne({
    status: "pending",
    $or: [{ personnelCode: person.value }, { mobile: phone.value }],
  }).lean();
  if (pending) return { error: "درخواست شما در انتظار بررسی کارشناس فناوری منطقه است." };
  const personnel = await Personnel.findOne({ personnelCode: person.value }).lean();
  const text = String(note || "").trim().slice(0, 500);
  const item = await ManagerTicket.create({
    personnelCode: person.value,
    mobile: phone.value,
    schoolCode: school,
    schoolName: unit.schoolName || "",
    districtCode: String(unit.districtCode),
    districtName: unit.districtName || "",
    firstName: personnel?.firstName || "",
    lastName: personnel?.lastName || "",
    note: text,
  });
  return { item };
}

export async function listManagerTickets(districtCode) {
  const filter = districtCode ? { districtCode: String(districtCode) } : {};
  const list = await ManagerTicket.find(filter).sort({ createdAt: -1 }).limit(300).lean();
  const codes = [...new Set(list.map((item) => item.personnelCode).filter(Boolean))];
  const people = codes.length
    ? await Personnel.find({ personnelCode: { $in: codes } }).select("personnelCode firstName lastName").lean()
    : [];
  const byCode = new Map(people.map((person) => [person.personnelCode, person]));
  return list.map((item) => {
    const person = byCode.get(item.personnelCode);
    return {
      ...item,
      firstName: person?.firstName || item.firstName || "",
      lastName: person?.lastName || item.lastName || "",
      fullName: personName(person) || personName(item),
    };
  });
}

export async function reviewManagerTicket({ id, action, reviewer }) {
  const ticket = await ManagerTicket.findById(id);
  if (!ticket || ticket.status !== "pending") return { error: "این درخواست قابل بررسی نیست." };
  if (reviewer.districtCode && String(ticket.districtCode) !== String(reviewer.districtCode)) {
    return { error: "این درخواست مربوط به منطقه شما نیست." };
  }
  if (action === "reject") {
    ticket.status = "rejected";
    ticket.reviewedBy = reviewer.id;
    await ticket.save();
    return { item: ticket };
  }
  if (action !== "approve") return { error: "عملیات نامعتبر است." };
  const personnel = await Personnel.findOne({ personnelCode: ticket.personnelCode }).lean();
  const fullName = personName(personnel) || personName(ticket);
  const byMobile = await User.findOne({ mobile: ticket.mobile });
  const byCode = await User.findOne({ personnelCode: ticket.personnelCode });
  if (byMobile && byCode && String(byMobile._id) !== String(byCode._id)) {
    return { error: "شماره همراه و کد پرسنلی به دو کاربر متفاوت تعلق دارد." };
  }
  const existing = byMobile || byCode;
  if (existing && (existing.mobile !== ticket.mobile || existing.personnelCode !== ticket.personnelCode)) {
    return { error: "این کد پرسنلی یا شماره همراه قبلاً برای کاربر دیگری ثبت شده است." };
  }
  const region = await applyUserRegion({ districtCode: ticket.districtCode, provinceCode: "17" });
  const districtCode = region.districtCode || ticket.districtCode;
  const passwordHash = existing?.passwordHash ? "" : await bcrypt.hash(String(ticket.personnelCode), 10);
  if (existing) {
    existing.roles = [...new Set([...(existing.roles || []), ROLES.org_unit_manager])];
    existing.schoolCodes = [...new Set([...(existing.schoolCodes || []).map(String), String(ticket.schoolCode)])];
    existing.districtCode = districtCode;
    existing.provinceCode = existing.provinceCode || region.provinceCode || "17";
    if (fullName) existing.fullName = fullName;
    if (!existing.passwordHash && passwordHash) existing.passwordHash = passwordHash;
    existing.isActive = true;
    existing.isLocked = false;
    await existing.save();
  } else {
    await User.create({
      mobile: ticket.mobile,
      personnelCode: ticket.personnelCode,
      fullName,
      roles: [ROLES.org_unit_manager],
      districtCode,
      provinceCode: region.provinceCode || "17",
      schoolCodes: [String(ticket.schoolCode)],
      isActive: true,
      isLocked: false,
      passwordHash,
    });
  }
  const sms = await sendSms(
    ticket.mobile,
    `سامانه رصد: کاربری مدیر واحد سازمانی شما تایید شد. با شماره ${ticket.mobile} وارد شوید. رمز عبور همان کد پرسنلی است.`
  );
  ticket.firstName = personnel?.firstName || ticket.firstName;
  ticket.lastName = personnel?.lastName || ticket.lastName;
  ticket.status = "approved";
  ticket.reviewedBy = reviewer.id;
  ticket.smsOk = Boolean(sms.ok && !sms.dev);
  await ticket.save();
  return {
    item: ticket,
    smsOk: ticket.smsOk,
    smsMessage: sms.dev ? "ارسال پیامک سامانه خاموش است. کاربر با رمز برابر کد پرسنلی می‌تواند وارد شود." : (sms.ok ? "" : sms.message || "پیامک ارسال نشد."),
  };
}
