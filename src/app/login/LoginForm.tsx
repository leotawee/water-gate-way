"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { signIn } from "./actions";
import { DangerCircleIcon } from "@solar-icons/react/linear/danger-circle";
import PasswordField from "@/components/PasswordField";
import RequiredMark from "@/app/admin/_components/RequiredMark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const MESSAGES = {
  invalid: "อีเมลหรือรหัสผ่านไม่ถูกต้อง",
  rate_limited: "พยายามบ่อยเกินไป ลองอีกครั้งภายหลัง",
} as const;

export default function LoginForm({ next, showForgot }: { next: string; showForgot?: boolean }) {
  const [state, action, pending] = useActionState(signIn, undefined);
  const error = state?.error ? MESSAGES[state.error] : null;
  // WHY: controlled, so React's form reset after the action keeps the email (as in RegisterForm); only the password clears.
  const [email, setEmail] = useState("");

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <div className="space-y-1.5">
        <Label htmlFor="email">
          อีเมล <RequiredMark />
        </Label>
        <Input
          id="email"
          name="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          type="email"
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          className="w-full"
        />
      </div>
      <div className="space-y-1.5">
        <PasswordField
          id="password"
          name="password"
          label="รหัสผ่าน"
          autoComplete="current-password"
          required
          reserveStatus={false}
        />
      </div>
      <div className="flex items-center justify-between gap-3">
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-fg">
          <input type="checkbox" name="remember" id="remember" className="size-4 accent-fg" /> จดจำฉันไว้ในอุปกรณ์นี้ 30 วัน
        </label>
        {showForgot && (
          <Link href="/forgot-password" className="min-h-11 inline-flex items-center text-sm font-bold text-accent underline underline-offset-2 hover:no-underline">
            ลืมรหัสผ่าน?
          </Link>
        )}
      </div>
      {/* WHY inline, not a modal: the error belongs to the fields it describes, and focus must
          stay in the form — a programmatic dialog sent keyboard users back to document.body. */}
      {error && (
        <p
          role="alert"
          className="anim-rise-in flex items-start gap-2 rounded-none border-l-4 border-danger bg-danger-soft px-3 py-2.5 text-sm font-bold text-danger"
        >
          <DangerCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            เข้าสู่ระบบไม่สำเร็จ <span className="font-normal">{error}</span>
          </span>
        </p>
      )}
      <Button type="submit" disabled={pending} aria-busy={pending} className="w-full">
        {pending ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบ"}
      </Button>
    </form>
  );
}
