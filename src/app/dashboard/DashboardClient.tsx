"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { WaterdropIcon } from "@solar-icons/react/linear/waterdrop";
import AppHeader from "@/components/AppHeader";
import { useGateStatus } from "@/hooks/useGateStatus";
import { isStale, STALE_MS } from "@/lib/telemetry/stale";

import type { Gate } from "@/lib/gates";
import type { SessionUser } from "@/lib/auth/session";
import CameraGrid from "./_components/CameraGrid";
import ElectricCard from "./_components/ElectricCard";
import FloatSwitchCard from "./_components/FloatSwitchCard";
import WireBreakCard from "./_components/WireBreakCard";
import WaterLevelChart from "./_components/WaterLevelChart";
import DetectionCard from "./_components/DetectionCard";
import ControlPanel from "./_components/ControlPanel";
import LevelGauge, { formatReceived } from "./_components/LevelGauge";
import SummaryStrip from "./_components/SummaryStrip";
import CardTitle from "@/components/CardTitle";
import { Button } from "@/components/ui/button";

const STALE_WARN_S = (STALE_MS / 1000) * (2 / 3); // WHY: amber at 2/3 of the stale window, so going stale is anticipated.

type Props = { gate: Gate; role: SessionUser["role"] };

/** Relative age for the received line: the operator needs "how stale", the title keeps the clock. */
function formatAge(iso: string, nowMs: number): string {
  const s = Math.max(0, Math.round((nowMs - new Date(iso).getTime()) / 1000));
  if (s < 90) return `เมื่อ ${s} วิที่แล้ว`;
  const m = Math.round(s / 60);
  if (m < 60) return `เมื่อ ${m} นาทีที่แล้ว`;
  return `เมื่อ ${Math.floor(m / 60)} ชม. ${m % 60} นาทีที่แล้ว`;
}

/** Wall-clock ms, ticking every second; null until mounted (avoids a server/client clock mismatch). */
function useNow(): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

const clock = new Intl.DateTimeFormat("th-TH", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

/** Gate title row under the shared AppHeader: the h1 is the gate, then its link state and a clock.
 *  WHY: the link state here is `stale` (telemetry age), never the page's own connection, so a dead feed cannot read ONLINE.
 *  `status` overrides the pill — used by NoDevice, where "online" would be a lie. */
function TitleRow({
  gate,
  stale,
  now,
  status,
}: {
  gate: Gate;
  stale: boolean;
  now: number | null;
  status?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="min-w-0 flex-1 basis-56">
        <h1 className="truncate text-xl font-bold text-fg sm:text-2xl">{gate.name}</h1>
        <p className="truncate text-sm text-muted">ระบบติดตามประตูน้ำแบบเรียลไทม์</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {status ??
          (stale ? (
            <span className="pill bg-danger-soft text-danger">
              <span className="size-2 rounded-full bg-danger" aria-hidden="true" />
              ขาดการเชื่อมต่อ
            </span>
          ) : (
            <span className="pill bg-on-soft text-on">
              <span className="size-2 rounded-full bg-on" aria-hidden="true" />
              ออนไลน์
            </span>
          ))}
        <span
          className="min-w-[5.5rem] rounded-xl bg-surface-2 px-3 py-2 text-center text-sm font-bold text-fg tabular-nums"
          aria-label="เวลาปัจจุบัน"
        >
          {now === null ? "--:--:--" : clock.format(now)}
        </span>
      </div>
    </div>
  );
}

const TILE =
  "min-w-0 rounded-2xl border border-border bg-surface p-5";

function LiveDashboard({ gate, role }: Props) {
  const now = useNow();
  const { status, conn, watch } = useGateStatus(gate.id);
  const stale = now === null || isStale(status, conn, now);
  const live = !stale;
  const receivedIso = status?.receivedAt ?? null;
  const ageSec = receivedIso && now !== null ? Math.max(0, (now - Date.parse(receivedIso)) / 1000) : null;
  const received = formatReceived(receivedIso);

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <AppHeader active={null} role={role} />
      <main
        id="main"
        className="stagger mx-auto grid w-full max-w-[1680px] flex-1 grid-cols-1 content-start gap-6 px-4 pt-6 pb-12 sm:px-6 lg:grid-cols-[minmax(0,1fr)_420px] lg:px-8"
      >
        {/* WHY: DOM order is the phone order (summary, cameras, controls, then readings); lg placement is explicit
            so the desktop layout does not depend on it. */}
        <div className="min-w-0 lg:col-span-full lg:row-start-1">
          <TitleRow gate={gate} stale={stale} now={now} />
        </div>
        {/* WHY: the time is the telemetry's own receivedAt, never the wall clock, so a dead feed cannot look fresh. */}
        {/* WHY: relative age is what the operator needs ("how stale?"); the absolute clock stays in title. */}
        <p
          className={`lg:col-span-full lg:row-start-2 ${
            ageSec !== null && ageSec >= STALE_WARN_S
              ? "text-sm font-bold tabular-nums text-warn"
              : "text-sm text-muted tabular-nums"
          }`}
          title={received ? `รายงานล่าสุด ${received}` : undefined}
        >
          {receivedIso && now
            ? `อุปกรณ์รายงาน${formatAge(receivedIso, now)}`
            : "ยังไม่ได้รับข้อมูลจากอุปกรณ์"}
        </p>

        <SummaryStrip status={status} stale={stale} />

        {/* Cameras stay as the customer drafted them: three dark tiles across the top. */}
        <div className="min-w-0 lg:col-span-full lg:row-start-3">
          <CameraGrid gateId={gate.id} />
        </div>

        {/* Viewer gets the same panel read-only: state is job #1 for every role. */}
        <aside className="min-w-0 lg:col-start-2 lg:row-start-5">
          <ControlPanel
            gateId={gate.id}
            devices={status?.devices ?? null}
            personCount={status?.personCount ?? null}
            mode={status?.mode ?? null}
            watch={watch}
            stale={stale}
            readOnly={role === "viewer"}
            isAdmin={role === "admin"}
          />
        </aside>

        {/* WHY: the AI count leads the readings (a person near the gate is the alert), electric takes the tall left
            tile, floats and wire-break share the row under it. DOM order = phone order: AI, electric, floats, wire. */}
        <section aria-labelledby="readings-heading" id="sensor-grid" className="min-w-0 lg:col-span-full lg:row-start-4">
          <h2 id="readings-heading" className="sr-only">
            ค่าที่วัดได้
          </h2>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,4fr)_minmax(0,6fr)] lg:grid-rows-[auto_1fr]">
            <div className="lg:col-start-2 lg:row-start-1">
              <DetectionCard personCount={status?.personCount ?? null} live={live} />
            </div>
            <div className={`${TILE} lg:col-start-1 lg:row-span-2 lg:row-start-1`}>
              <ElectricCard pzem={status?.pzem ?? null} devices={status?.devices ?? null} live={live} />
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:col-start-2 lg:row-start-2">
              <div className={TILE + " flex flex-col"}>
                <FloatSwitchCard />
              </div>
              <div className={TILE + " flex flex-col"}>
                <WireBreakCard wireBreak={status?.wireBreak ?? null} live={live} />
              </div>
            </div>
          </div>
        </section>

        {/* WHY: water and controls share a grid row, so both panels end on the same line. */}
        <div className="flex min-w-0 flex-col lg:col-start-1 lg:row-start-5">
          <section
            aria-labelledby="water-level-heading"
            className={`${TILE} flex flex-1 flex-col sm:p-6`}
          >
            <CardTitle id="water-level-heading" as="h2" icon={WaterdropIcon} className="mb-4 text-base">
              ระดับน้ำ
            </CardTitle>
            <div className="grid flex-1 grid-cols-1 gap-6 md:grid-cols-[auto_minmax(0,1fr)]">
              <LevelGauge
                liquid={status?.radar.liquid ?? null}
                airGap={status?.radar.airGap ?? null}
                live={live}
                receivedAt={status?.receivedAt ?? null}
              />
              <WaterLevelChart gateId={gate.id} />
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

function NoDevice({ gate, role }: { gate: Gate; role: SessionUser["role"] }) {
  const now = useNow();
  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      {/* WHY the same AppHeader as LiveDashboard: switching a gate to "มีอุปกรณ์" must not swap
          the page's whole chrome — pre-install and live read as one surface. The pill says what IS
          true here (not installed); telemetry never flows, so "online" would be a lie. */}
      <AppHeader active={null} role={role} />
      <main
        id="main"
        className="stagger mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-6 px-4 py-10 sm:px-6"
      >
        <TitleRow
          gate={gate}
          stale
          now={now}
          status={
            <span className="pill bg-surface-2 text-muted">
              <span className="size-2 rounded-full border border-muted" aria-hidden="true" />
              ยังไม่ติดตั้งอุปกรณ์
            </span>
          }
        />
        <section className="rounded-2xl border border-border bg-surface p-6 text-center sm:p-8">
          <h2 className="text-base font-bold text-fg">ประตูนี้ยังไม่มีเซนเซอร์หรือกล้อง</h2>
          <p className="mx-auto mt-2 max-w-prose text-sm text-fg">
            เมื่อติดตั้งบอร์ด STM32 และกล้องแล้ว ผู้ดูแลระบบเปิด &ldquo;มีอุปกรณ์&rdquo; ในหน้าจัดการประตูน้ำ หน้านี้จะแสดงระดับน้ำ
            ปุ่มควบคุม และกล้องสด
          </p>
          <p className="mt-3 text-sm text-muted tabular-nums">
            พิกัด {gate.lat.toFixed(4)}, {gate.lng.toFixed(4)}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Button variant="outline" asChild>
              <Link href="/">กลับไปแผนที่</Link>
            </Button>
            {role === "admin" && (
              <Button variant="outline" asChild>
                <Link href="/admin/gates">จัดการประตูน้ำ</Link>
              </Button>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

export default function DashboardClient({ gate, role }: Props) {
  // WHY gate.hasDevice: gates without hardware never open the telemetry stream or camera sessions.
  // WHY key={gate.id}: a client-side ?gate= navigation must remount every hook (SSE, chart poll)
  // and clear ControlPanel's pending notes — otherwise gate-1's stream and notes leak into
  // gate-2's screen.
  return gate.hasDevice ? (
    <LiveDashboard key={gate.id} gate={gate} role={role} />
  ) : (
    <NoDevice gate={gate} role={role} />
  );
}
