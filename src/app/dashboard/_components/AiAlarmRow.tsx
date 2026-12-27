"use client";

// The AI Alarm row (owner request 2026-11-10). The siren automation itself runs on the server
// (src/lib/control/nightWatch.ts), with or without this page open; the row shows its state and
// sends the operator's orders.
import { useEffect, useState } from "react";
import { BellRingIcon } from "@solar-icons/react/linear/bell-ring";
import { DangerCircleIcon } from "@solar-icons/react/linear/danger-circle";
import { HandIcon } from "@solar-icons/react/linear/hand";
import StatePill from "@/components/StatePill";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { StatusLine, type SwitchStatus } from "@/components/DeviceSwitch";
import type { PanelCommand } from "@/lib/control/commands";
import { windowOpen, type WatchView } from "@/lib/control/nightWatch";
import { aiAlarmView } from "./aiAlarmView";

const BANGKOK_TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Bangkok",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const ORDER: Partial<Record<PanelCommand, string>> = {
  REARM: "กลับสู่อัตโนมัติ",
  DEMO1: "เปิดโหมดทดลอง",
  DEMO0: "ปิดโหมดทดลอง",
};

const ACTION =
  "inline-flex min-h-11 w-full min-w-20 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-control bg-surface px-4 text-sm font-bold text-fg transition-colors duration-(--dur-base) hover:bg-surface-2 active:translate-y-px sm:w-auto";

type Props = {
  personCount: number | null;
  /** The siren's reported state (devices.alarm). null = unknown/stale. */
  alarm: boolean | null;
  /** false for viewers: they see the state, only operator/admin can silence. */
  canControl: boolean;
  /** WHY: the demo toggle defeats the night window — never offer it to operators. */
  isAdmin?: boolean;
  /** The server's automation; null = off or not reported yet, shown as unknown. */
  watch: WatchView | null;
  stale: boolean;
  /** Last order to the automation (re-arm, demo). */
  status: SwitchStatus | null;
  onCommand: (cmd: PanelCommand) => void;
};

export default function AiAlarmRow({ personCount, alarm, canControl, isAdmin = false, watch, stale, status, onCommand }: Props) {
  const [now, setNow] = useState<number | null>(null);

  // Clock: Bangkok-local minute readout, ticking every second (repo idiom, cf. DashboardClient useNow).
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const silenced = watch?.silenced ?? false;
  const demo = watch !== null && now !== null && now < watch.demoUntil;
  const windowOk = watch !== null && now !== null && windowOpen(now, watch.demoUntil);
  const watching = personCount !== null && personCount > 0 && windowOk && !stale;

  const view = aiAlarmView({ personCount, alarm, stale: stale || watch === null, windowOk, silenced });
  const chipTone =
    view.tone === "danger" ? "bg-danger-soft text-danger" : view.tone === "warn" ? "bg-warn-soft text-warn" : "bg-off-soft text-off";

  return (
    <div className="py-3">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className={`grid size-10 shrink-0 place-items-center rounded-xl transition-colors duration-(--dur-base) ${chipTone}`}>
            <BellRingIcon className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-base font-bold text-fg">AI Alarm</p>
            <p className="flex items-center gap-1.5 text-sm text-muted">
              <StatePill tone={view.tone}>{view.label}</StatePill>
            </p>
          </div>
        </div>

        {canControl && watching && !silenced && (
          <button type="button" onClick={() => onCommand("A0")} className={ACTION}>
            <HandIcon className="size-4" aria-hidden="true" />
            ปิดชั่วคราว
          </button>
        )}
        {/* WHY it asks first: someone is still on camera, so re-arming sounds the siren at once.
            WHY uncontrolled: the dialog unmounts with this branch when the person leaves. */}
        {canControl && watching && silenced && (
          <AlertDialog>
            <AlertDialogTrigger className={ACTION}>กลับสู่อัตโนมัติ</AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogMedia className="bg-danger-soft text-danger">
                  <DangerCircleIcon />
                </AlertDialogMedia>
                <AlertDialogTitle>กลับสู่อัตโนมัติ?</AlertDialogTitle>
                <AlertDialogDescription>
                  กล้องยังเห็นคนอยู่ ไซเรนจะดังที่หน้างานทันทีเมื่อยืนยัน
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>ยกเลิก</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={() => onCommand("REARM")}>
                  กลับสู่อัตโนมัติ
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>

      <p className="mt-1.5 pl-[3.25rem] text-sm text-muted">{view.detail}</p>

      {canControl && (
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 pl-[3.25rem] text-sm text-muted">
          {isAdmin && (
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={demo}
              disabled={watch === null}
              onChange={(e) => onCommand(e.target.checked ? "DEMO1" : "DEMO0")}
              className="size-4 accent-fg"
            />
            โหมดทดลอง (demo): ไม่จำกัดช่วงเวลา นาน 1 ชั่วโมง
          </label>
          )}
          <span aria-hidden="true">·</span>
          <span>เวลาไทย {now === null ? "--:--" : BANGKOK_TIME.format(new Date(now))}</span>
          <span aria-hidden="true">·</span>
          <span>{watch ? "ระบบเฝ้าระวังเอง ไม่ต้องเปิดหน้านี้ค้างไว้" : "ระบบเฝ้าระวังอัตโนมัติยังไม่ทำงาน"}</span>
        </p>
      )}
      {status && (
        <p className="mt-1.5 pl-[3.25rem] text-sm" aria-live="polite">
          <StatusLine status={status} label={ORDER[status.cmd] ?? status.cmd} onRetry={() => onCommand(status.cmd)} />
        </p>
      )}
    </div>
  );
}
