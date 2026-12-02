import User from "@/models/User";
import {
  UNKNOWN_USER_MESSAGE,
  LOCKED_USER_MESSAGE,
  DISABLED_USER_MESSAGE,
} from "./constants";

export async function resolveLoginUser(mobile) {
  const user = await User.findOne({ mobile });
  if (!user) {
    return { ok: false, status: 403, message: UNKNOWN_USER_MESSAGE };
  }
  if (!user.isActive) {
    return { ok: false, status: 403, message: DISABLED_USER_MESSAGE };
  }
  if (user.isLocked) {
    return { ok: false, status: 403, message: LOCKED_USER_MESSAGE };
  }

  return { ok: true, user };
}
