import type { GateStatus } from "@/lib/telemetry/parseStatus";
import { LinkMinimalisticIcon } from "@solar-icons/react/linear/link-minimalistic";
import CardTitle from "@/components/CardTitle";
import InstrumentChip from "./InstrumentChip";

const WIRES = [
  { key: "red", label: "WB1 (สายแดง)" },
  { key: "blue", label: "WB2 (สายน้ำเงิน)" },
] as const;

/** Wire-break loops; a broken loop is an alarm, so it uses the danger tone. */
export default function WireBreakCard({ wireBreak, live }: { wireBreak: GateStatus["wireBreak"] | null; live: boolean }) {
  return (
    <section aria-labelledby="wire-heading" className="instr-frame flex h-full min-w-0 flex-col p-5">
      <CardTitle id="wire-heading" icon={LinkMinimalisticIcon}>
        สายขาด
      </CardTitle>
      {/* WHY fills the grid row the electric card stretches: the dl centers instead of leaving
          a dead zone under the last row. */}
      <dl className="mt-2 flex h-full flex-1 flex-col justify-center">
        {WIRES.map(({ key, label }) => {
          // WHY: stale telemetry must never look live; an unread loop reads as unknown.
          const broken = live ? (wireBreak?.[key] ?? null) : null;
          return (
            <div key={key} className="flex items-center justify-between gap-4 py-1.5">
              <dt className="text-sm text-muted">{label}</dt>
              <dd>
                {broken === null ? (
                  <InstrumentChip tone="unknown">ไม่ทราบสถานะ</InstrumentChip>
                ) : broken ? (
                  <InstrumentChip tone="danger">ขาด</InstrumentChip>
                ) : (
                  <InstrumentChip tone="on">ปกติ</InstrumentChip>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
