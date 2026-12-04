"use client";

import { useState } from "react";
import { DangerTriangleIcon } from "@solar-icons/react/linear/danger-triangle";
import { EyeIcon } from "@solar-icons/react/linear/eye";
import { EyeOffIcon } from "@solar-icons/react/linear/eye-off";
import { isCapsLockOn } from "@/lib/capsLock";
import RequiredMark from "@/app/admin/_components/RequiredMark";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type PasswordFieldProps = {
  id: string;
  name: string;
  label: string;
  autoComplete: "current-password" | "new-password";
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  invalid?: boolean;
  describedBy?: string;
  hint?: React.ReactNode;
  /** WHY default true: forms that rely on the reserved line need no change. When false the line still
   *  appears while Caps Lock is on — the warning must survive even where the reserved gap is dropped. */
  reserveStatus?: boolean;
};

export default function PasswordField({
  id,
  name,
  label,
  autoComplete,
  required,
  minLength,
  maxLength,
  invalid,
  describedBy,
  hint,
  reserveStatus = true,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const [caps, setCaps] = useState(false);

  return (
    <>
      <Label htmlFor={id}>
        {label} {required && <RequiredMark />}
      </Label>
      <div className="relative">
        <Input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required={required}
          minLength={minLength}
          maxLength={maxLength}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className="w-full pr-12"
          onKeyDown={(e) => setCaps(isCapsLockOn(e))}
          onKeyUp={(e) => setCaps(isCapsLockOn(e))}
          onBlur={() => setCaps(false)}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label="แสดงรหัสผ่าน"
          aria-pressed={visible}
          aria-controls={id}
          className="absolute inset-y-0 right-0 flex size-11 cursor-pointer items-center justify-center rounded-md text-muted hover:text-fg"
        >
          {visible ? (
            <EyeOffIcon className="size-4" aria-hidden="true" />
          ) : (
            <EyeIcon className="size-4" aria-hidden="true" />
          )}
        </button>
      </div>
      {hint}
      {/* Reserved status line (cf. DeviceSwitch StatusLine): one fixed height so toggling
          Caps Lock never shoves the layout. WHY no fade: per-keystroke feedback — the text appearing
          in place reads faster than a 180 ms fade. */}
      {(reserveStatus || caps) && (
      <p role="status" className="mt-1.5 flex min-h-5 items-center gap-2 text-sm font-bold text-warn">
        {caps && (
          <>
            <DangerTriangleIcon className="size-4 shrink-0" aria-hidden="true" />
            เปิด Caps Lock อยู่ รหัสผ่านอาจพิมพ์เป็นตัวพิมพ์ใหญ่
          </>
        )}
      </p>
      )}
    </>
  );
}
