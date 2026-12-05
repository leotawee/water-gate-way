import { WaterIcon } from "@solar-icons/react/linear/water";
import CardTitle from "@/components/CardTitle";
import InstrumentChip from "./InstrumentChip";

// The STM32 reads the water level from RS485 RADAR first, falls back to ALS-MPM RADAR, then to the floats (owner, 2026-11-09).
// shortcut: the 46-byte status frame carries no "active source" field, so the active one is fixed here from the owner's word and
// shown only while telemetry is live; a firmware fallback is invisible. Upgrade: send the active source in the frame.
const ACTIVE = "rs485";
const SOURCES = [
  { key: "rs485", label: "RS485 RADAR" },
  { key: "als", label: "ALS-MPM RADAR" },
  { key: "float", label: "ลูกลอย" },
] as const;

const ROW = "flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-1.5";

/** Level sensors in fallback order with the one in use (on/off/unknown vocabulary). */
export default function FloatSwitchCard({ live }: { live: boolean }) {
  return (
    <section aria-labelledby="float-heading" className="instr-frame flex h-full min-w-0 flex-col p-5">
      <CardTitle id="float-heading" icon={WaterIcon}>
        เซ็นเซอร์วัดระดับน้ำ
      </CardTitle>
      {/* WHY fills the grid row the electric card stretches: the dl centers instead of leaving
          a dead zone under the last row. */}
      <dl className="mt-2 flex h-full flex-1 flex-col justify-center">
        {SOURCES.map(({ key, label }) => (
          <div key={key} className={ROW}>
            <dt className="text-sm text-muted">{label}</dt>
            <dd>
              {/* WHY: stale telemetry must never look live, so it reads as unknown. */}
              {!live ? (
                <InstrumentChip tone="unknown">ไม่ทราบสถานะ</InstrumentChip>
              ) : key === ACTIVE ? (
                <InstrumentChip tone="on">ใช้อยู่</InstrumentChip>
              ) : (
                <InstrumentChip tone="off">สำรอง</InstrumentChip>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
