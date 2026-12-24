"use client";

import { useActionState } from "react";
import { verifyMfa } from "./actions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

const MESSAGES = {
  invalid: "รหัสไม่ถูกต้องหรือหมดอายุ",
  rate_limited: "ลองบ่อยเกินไป รอ 15 นาทีแล้วลองใหม่",
  sent: "ส่งรหัสใหม่แล้ว ใช้รหัสล่าสุด",
  failed: "ส่งอีเมลไม่สำเร็จ ลองอีกครั้ง",
} as const;

export default function MfaForm({ next, failed }: { next: string; failed: boolean }) {
  // The form resets after each action, so a refused code is cleared for the next try.
  const [state, action, pending] = useActionState(verifyMfa, undefined);
  const message = state?.message ?? (failed ? "failed" : null);

  return (
    <form action={action} className="space-y-4 text-center">
      <input type="hidden" name="next" value={next} />
      <div className="space-y-2">
        <Label htmlFor="code" className="justify-center">
          รหัส 6 หลัก
        </Label>
        <p id="code-hint" className="text-xs text-muted">
          รหัสใช้ได้ 5 นาที
        </p>
        {/* WHY one input drawn as six boxes: paste and one-time-code autofill keep working.
            No maxLength: it would cut a pasted "123 456" before the spaces are stripped. */}
        <input
          id="code"
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          required
          autoFocus
          aria-describedby="code-hint"
          aria-invalid={state?.message === "invalid" || undefined}
          onInput={(e) => {
            e.currentTarget.value = e.currentTarget.value.replace(/\D/g, "").slice(0, 6);
          }}
          className="otp-input"
        />
      </div>
      {message && (
        <p
          role={message === "sent" ? "status" : "alert"}
          className={`rounded-md px-3 py-2 text-sm ${message === "sent" ? "bg-on-soft text-on" : "bg-danger-soft text-danger"}`}
        >
          {MESSAGES[message]}
        </p>
      )}
      {/* WHY first in the DOM: pressing Enter submits the first submit button. */}
      <Button type="submit" className="w-full" disabled={pending} aria-busy={pending}>
        ยืนยัน
      </Button>
      <Button type="submit" name="intent" value="resend" variant="ghost" className="w-full" formNoValidate disabled={pending}>
        ไม่ได้รับอีเมล? ส่งรหัสอีกครั้ง
      </Button>
    </form>
  );
}
