"use client";

import { useActionState } from "react";
import { verifyMfa } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const MESSAGES = {
  invalid: "รหัสไม่ถูกต้องหรือหมดอายุ",
  rate_limited: "ลองบ่อยเกินไป รอ 15 นาทีแล้วลองใหม่",
  sent: "ส่งรหัสใหม่แล้ว ใช้รหัสล่าสุด",
  failed: "ส่งอีเมลไม่สำเร็จ ลองอีกครั้ง",
} as const;

export default function MfaForm({ next, failed }: { next: string; failed: boolean }) {
  const [state, action, pending] = useActionState(verifyMfa, undefined);
  const message = state?.message ?? (failed ? "failed" : null);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <div className="space-y-1.5">
        <Label htmlFor="code">รหัส 6 หลัก</Label>
        <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={16} className="w-full" />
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
      <Button type="submit" name="intent" value="resend" variant="outline" className="w-full" disabled={pending}>
        ส่งรหัสอีกครั้ง
      </Button>
    </form>
  );
}
