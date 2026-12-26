import { WaterIcon } from "@solar-icons/react/linear/water";
import CardTitle from "@/components/CardTitle";

// The STM32 reads the water level from RS485 RADAR first, falls back to ALS-MPM RADAR, then to the floats (owner, 2026-11-09).
// WHY no "in use" pill: the 46-byte status frame carries no active-source field, so the page cannot know which one is
// in use; naming one would hide a fallback. Send the active source in the frame before showing it here.
const SOURCES = [
  { label: "RS485 RADAR", role: "ตัวหลัก" },
  { label: "ALS-MPM RADAR", role: "สำรองลำดับ 1" },
  { label: "ลูกลอย", role: "สำรองลำดับ 2" },
] as const;

/** Level sensors in the controller's fallback order. */
export default function FloatSwitchCard() {
  return (
    <section aria-labelledby="float-heading" className="flex h-full min-w-0 flex-col">
      <CardTitle id="float-heading" icon={WaterIcon}>
        ลำดับเซ็นเซอร์ระดับน้ำ
      </CardTitle>
      {/* WHY fills the grid row the electric card stretches: the dl centers instead of leaving
          a dead zone under the last row. */}
      <dl className="mt-2 flex flex-1 flex-col justify-center">
        {SOURCES.map(({ label, role }) => (
          <div key={label} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-1.5">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="text-sm font-bold text-fg">{role}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-1 text-sm text-muted">อุปกรณ์ไม่ได้รายงานว่ากำลังใช้ตัวไหน</p>
    </section>
  );
}
