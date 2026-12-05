"use client";

import { useActionState } from "react";
import { resetPassword } from "./actions";
import { DangerCircleIcon } from "@solar-icons/react/linear/danger-circle";
import PasswordField from "@/components/PasswordField";
import { Button } from "@/components/ui/button";

const MESSAGES = {
  invalid: "ลิงก์นี้ไม่ถูกต้องหรือหมดอายุแล้ว ขอลิงก์ใหม่ได้ที่หน้า “ลืมรหัสผ่าน”",
  rate_limited: "พยายามบ่อยเกินไป ลองอีกครั้งภายหลัง",
  mismatch: "รหัสผ่านสองช่องไม่ตรงกัน",
  password: "รหัสผ่านต้องมี 8–1024 ตัวอักษร",
} as const;

export default function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPassword, undefined);
  const error = state?.error ? MESSAGES[state.error] : null;

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="token" value={token} />
      <PasswordField id="new-password" name="password" label="รหัสผ่านใหม่" autoComplete="new-password" required />
      <PasswordField id="confirm-password" name="confirm" label="ยืนยันรหัสผ่านใหม่" autoComplete="new-password" required />
      {error && (
        <p role="alert" className="flex items-start gap-1.5 rounded-none border-l-4 border-danger bg-danger-soft px-3 py-2 text-sm text-danger">
          <DangerCircleIcon className="size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={pending} aria-busy={pending}>
        ตั้งรหัสผ่านใหม่
      </Button>
    </form>
  );
}
