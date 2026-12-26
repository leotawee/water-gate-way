"use client";

// DEMO (owner request 2026-11-10): the "AI Alarm" row replaces the read-only master-relay row.
// Behaviour: when the camera detects a person during the night window (21:00-06:00 Asia/Bangkok),
// the siren turns ON automatically (command A1 on the normal authenticated path); operator/admin
// can silence it once (A0) for maintenance - the silence latches until the person leaves the
// frame, then the system re-arms by itself.
// KNOWN LIMITATION (must move before production): this automation runs in the browser, so it only
// works while an operator/admin dashboard tab is open. The production home for the night-watch
// logic is a small worker on the droplet (subscribe the person topic, publish A1/A0, keep the
// override in the DB) or on the Pi itself.
import { useEffect, useRef, useState } from "react";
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
import type { Command } from "@/lib/control/commands";
import { aiAlarmView } from "./aiAlarmView";

const BANGKOK_TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Bangkok",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** Night watch window in Bangkok local time: 21:00 up to (not including) 06:00. */
function bangkokMinutes(now: number): number {
  const [h, m] = BANGKOK_TIME.format(new Date(now)).split(":").map(Number);
  return h * 60 + m;
}
const inNightWindow = (mins: number) => mins >= 21 * 60 || mins < 6 * 60;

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
  /** true = telemetry feed stale: suppress auto-fire AND auto-stop (siren stays on = safe direction). */
  stale: boolean;
  /** A siren command is still being sent; the panel drops a second one, so the automation waits. */
  busy: boolean;
  /** Send A1 (auto) / A0 (silence) on the normal authenticated command path. */
  onCommand: (cmd: Command) => void;
};

export default function AiAlarmRow({ personCount, alarm, canControl, isAdmin = false, stale, busy, onCommand }: Props) {
  const [now, setNow] = useState<number | null>(null);
  const [demoAllDay, setDemoAllDay] = useState(false);
  // Detection episodes: one episode = one absent -> present transition of the person count.
  const [prevPerson, setPrevPerson] = useState(personCount !== null && personCount > 0);
  const [episode, setEpisode] = useState(0);
  // The episode that was silenced (maintenance latch); null = fully automatic.
  const [silencedEpisode, setSilencedEpisode] = useState<number | null>(null);
  // The episode already auto-fired, in a ref: firing must not wait for a re-render.
  const firedEpisode = useRef<number | null>(null);
  // The episode already auto-stopped (A0 on confirmed zero), same reason.
  const stoppedEpisode = useRef<number | null>(null);

  const person = personCount !== null && personCount > 0;

  // Clock: Bangkok-local minute readout, ticking every second (repo idiom, cf. DashboardClient useNow).
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  // Adjust episode state when the person count changes (react.dev "adjusting state when props change"):
  // absent -> present opens a new episode; present -> absent clears the maintenance latch (re-arm).
  if (person !== prevPerson) {
    setPrevPerson(person);
    if (person) setEpisode((e) => e + 1);
    else setSilencedEpisode(null);
  }

  const silenced = silencedEpisode === episode;
  const windowOk = demoAllDay || (now === null ? false : inNightWindow(bangkokMinutes(now)));
  // WHY !stale on both legs (audit 2026-11-11): the automation must not actuate from a feed the
  // page itself labels stale — fire AND stop are suppressed, the siren stays on (safe direction).
  const watching = person && windowOk && !stale;
  const triggered = watching && !silenced;

  // The automatic siren: once per episode, unless already reported on. Unknown alarm state still
  // fires (safe direction). A ref latch keeps the command to one shot per episode.
  useEffect(() => {
    if (!triggered || !canControl || alarm === true || busy) return;
    if (firedEpisode.current === episode) return;
    firedEpisode.current = episode;
    stoppedEpisode.current = null;
    onCommand("A1");
  }, [triggered, canControl, alarm, busy, episode, onCommand]);

  // The automatic stop (owner request 2026-11-10): when the count returns to a CONFIRMED zero and
  // this episode auto-fired, stop the siren right away (A0) — the alarm only lasts while someone
  // is on camera. WHY personCount === 0 strictly: a null count is a stale/dropped feed, and a
  // dropped feed during a real intrusion must leave the siren on. WHY skip when silenced: the
  // human already stopped it and the latch must survive until the next episode.
  useEffect(() => {
    if (stale || busy) return; // a stale zero is untrusted — keep the siren on
    if (personCount !== 0) return;
    if (firedEpisode.current !== episode) return;
    if (silencedEpisode === episode) return;
    if (stoppedEpisode.current === episode) return;
    stoppedEpisode.current = episode;
    onCommand("A0");
  }, [personCount, episode, silencedEpisode, canControl, onCommand, stale, busy]);

  const silence = () => {
    setSilencedEpisode(episode);
    onCommand("A0");
  };
  const rearm = () => {
    firedEpisode.current = null;
    setSilencedEpisode(null);
  };

  const view = aiAlarmView({ personCount, alarm, stale, windowOk, silenced });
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

        {canControl && triggered && (
          <button type="button" onClick={silence} className={ACTION}>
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
                <AlertDialogAction variant="destructive" onClick={rearm}>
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
              checked={demoAllDay}
              onChange={(e) => setDemoAllDay(e.target.checked)}
              className="size-4 accent-fg"
            />
            โหมดทดลอง (demo): ไม่จำกัดช่วงเวลา
          </label>
          )}
          <span aria-hidden="true">·</span>
          <span>เวลาไทย {now === null ? "--:--" : BANGKOK_TIME.format(new Date(now))}</span>
          <span aria-hidden="true">·</span>
          <span className="font-bold text-warn">เฝ้าระวังทำงานเฉพาะเมื่อเปิดหน้านี้ค้างไว้</span>
        </p>
      )}
    </div>
  );
}
