import { ROLE_THAI } from "../_components/shared";

export type LogEntry = {
  source: "control" | "admin" | "account";
  /** Device command, or the audit action code. */
  code: string;
  /** Command status, or the action's stored detail; "" when there is none. */
  extra: string;
  /** What it was done to (gate name, account email); "" when the row is about the user themselves. */
  subject: string;
};

const DEVICES: Record<string, string> = { P: "ปั๊ม 1", R: "ปั๊ม 2", A: "สัญญาณเตือน", L: "ไฟส่องสว่าง" };
// Orders to the server's night watch (WATCH_COMMANDS).
const WATCH: Record<string, string> = {
  REARM: "ให้ไซเรนกลับสู่อัตโนมัติ",
  DEMO1: "เปิดโหมดทดลองไซเรน",
  DEMO0: "ปิดโหมดทดลองไซเรน",
};
const MODES: Record<string, string> = { AUTO: "อัตโนมัติ", MANUAL: "ควบคุมเอง", OFF: "OFF" };
// WHY "ส่งแล้ว", not "สำเร็จ": the row is written when the command leaves the server, before the device answers.
const STATUS: Record<string, string> = {
  sent: "ส่งแล้ว",
  failed: "ส่งไม่ถึงอุปกรณ์",
  rejected: "ไม่รับคำสั่ง",
  rate_limited: "สั่งถี่เกินไป",
};
const ACTIONS: Record<string, string> = {
  "user.register": "สมัครบัญชี",
  "user.create": "สร้างบัญชี",
  "user.disable": "ปิดใช้งานบัญชี",
  "user.enable": "เปิดใช้งานบัญชี",
  "user.password_reset": "ตั้งรหัสผ่านใหม่ให้บัญชี",
  "gate.create": "เพิ่มประตูน้ำ",
  "gate.update": "แก้ไขประตูน้ำ",
  "gate.activate": "แสดงประตูน้ำบนแผนที่",
  "gate.deactivate": "ซ่อนประตูน้ำจากแผนที่",
  "login.ok": "เข้าสู่ระบบ",
  "login.fail": "เข้าสู่ระบบไม่สำเร็จ",
  logout: "ออกจากระบบ",
  "mfa.ok": "ยืนยันรหัสจากอีเมลแล้ว",
  "mfa.fail": "กรอกรหัสจากอีเมลไม่ถูกต้อง",
  "password.reset": "ตั้งรหัสผ่านใหม่ผ่านอีเมล",
  "profile.update": "แก้ไขโปรไฟล์",
  "avatar.update": "เปลี่ยนรูปโปรไฟล์",
  "avatar.remove": "ลบรูปโปรไฟล์",
};
const EXTRA: Record<string, string> = {
  google: "ผ่านบัญชี Google",
  invalid_credentials: "อีเมลหรือรหัสผ่านไม่ถูกต้อง",
  disabled: "บัญชีถูกปิดใช้งาน",
};

function commandText(code: string): string {
  if (Object.hasOwn(MODES, code)) return `สลับเป็นโหมด ${MODES[code]}`;
  if (Object.hasOwn(WATCH, code)) return WATCH[code];
  const [, device, target] = /^([PRAL])([01])$/.exec(code) ?? [];
  return device ? `สั่ง${target === "1" ? "เปิด" : "ปิด"}${DEVICES[device]}` : `คำสั่งที่ไม่รู้จัก "${code}"`;
}

function actionText(code: string): string {
  if (Object.hasOwn(ACTIONS, code)) return ACTIONS[code];
  const role = /^user\.role:(.+)$/.exec(code)?.[1];
  // WHY the raw code as a fallback: an action added later must show up here, not disappear.
  return role ? `เปลี่ยนบทบาทเป็น${ROLE_THAI[role] ?? role}` : code;
}

/** One audit row in words: what happened, then where and with what outcome. */
export function describeLog({ source, code, extra, subject }: LogEntry): { title: string; note: string } {
  const known = source === "control" ? STATUS : EXTRA;
  const outcome = Object.hasOwn(known, extra) ? known[extra] : extra;
  return {
    title: source === "control" ? commandText(code) : actionText(code),
    note: [subject, outcome].filter(Boolean).join(" · "),
  };
}

/** A real calendar day as YYYY-MM-DD, or "" (filter off). WHY strict: Postgres rejects 2026-02-31 with an error. */
export function dayParam(raw: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || raw < "1000") return "";
  const d = new Date(`${raw}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(raw) ? raw : "";
}
