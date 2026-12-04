"use client";

import { useActionState, useState } from "react";
import { register, type RegisterState } from "./actions";
import { DangerCircleIcon } from "@solar-icons/react/linear/danger-circle";
import PasswordField from "@/components/PasswordField";
import RequiredMark from "@/app/admin/_components/RequiredMark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function message(state: RegisterState): string | null {
  switch (state?.error) {
    case "email":
      return "รูปแบบอีเมลไม่ถูกต้อง";
    case "password":
      return "รหัสผ่านต้องมี 8 ถึง 1024 ตัวอักษร";
    case "mismatch":
      return "รหัสผ่านทั้งสองช่องไม่ตรงกัน";
    case "rate_limited":
      return `สมัครบ่อยเกินไป ลองอีกครั้งใน ${Math.ceil((state.retryAfterSec ?? 60) / 60)} นาที`;
    default:
      return null;
  }
}

export default function RegisterForm() {
  const [state, action, pending] = useActionState(register, undefined);
  // WHY: controlled, so React's reset after the action leaves the email in place; the passwords clear.
  const [email, setEmail] = useState("");
  const error = message(state);

  return (
    <form action={action} className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="email">
          อีเมล <RequiredMark />
        </Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          maxLength={254}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={state?.error === "email" || undefined}
          className="w-full"
        />
      </div>
      <div className="space-y-1.5">
        <PasswordField
          id="password"
          name="password"
          label="รหัสผ่าน"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={1024}
          describedBy="password-rule"
          invalid={state?.error === "password"}
          hint={
            <p id="password-rule" className="text-sm text-muted">
              อย่างน้อย 8 ตัวอักษร
            </p>
          }
        />
      </div>
      <div className="space-y-1.5">
        <PasswordField
          id="confirm"
          name="confirm"
          label="ยืนยันรหัสผ่าน"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={1024}
          invalid={state?.error === "mismatch"}
        />
      </div>
      {/* WHY inline, not a modal: same contract as LoginForm — the error sits with its fields
          and focus never leaves the form. */}
      {error && (
        <p
          role="alert"
          className="anim-rise-in flex items-start gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm font-bold text-danger"
        >
          <DangerCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            สมัครใช้งานไม่สำเร็จ — <span className="font-normal">{error}</span>
          </span>
        </p>
      )}
      <Button type="submit" disabled={pending} aria-busy={pending} className="w-full">
        {pending ? "กำลังสมัคร…" : "สมัครใช้งาน"}
      </Button>
    </form>
  );
}
