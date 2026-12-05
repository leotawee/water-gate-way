"use client";

import { useActionState } from "react";
import { requestReset } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import RequiredMark from "@/app/admin/_components/RequiredMark";

export default function ForgotForm() {
  const [state, action, pending] = useActionState(requestReset, undefined);

  return (
    <form action={action} className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="forgot-email">
          อีเมล <RequiredMark />
        </Label>
        <Input
          id="forgot-email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          maxLength={254}
          className="w-full"
        />
      </div>
      {state?.error === "rate_limited" && (
        <p role="alert" className="rounded-none border-l-4 border-warn bg-warn-soft px-3 py-2 text-sm text-warn">
          พยายามบ่อยเกินไป ลองอีกครั้งในอีกประมาณ {Math.ceil(state.retryAfterSec / 60)} นาที
        </p>
      )}
      <Button type="submit" className="w-full" disabled={pending} aria-busy={pending}>
        ส่งลิงก์รีเซ็ตรหัสผ่าน
      </Button>
    </form>
  );
}
