import { EyeScanIcon } from "@solar-icons/react/linear/eye-scan";
import CardTitle from "@/components/CardTitle";
import InstrumentChip from "./InstrumentChip";

/** AI person count from the Pi's detector. It renders its own tile because a person near the gate is the one
 *  reading that changes the tile's tint: seen = warn surface, otherwise the plain panel. */
export default function DetectionCard({ personCount, live = true }: { personCount: number | null; live?: boolean }) {
  const unknown = personCount === null || !live;
  const seen = !unknown && personCount > 0;
  return (
    <section
      aria-labelledby="detection-heading"
      className={`min-w-0 self-start rounded-none border-2 p-5 transition-colors duration-(--dur-base) ${
        seen ? "border-warn bg-surface" : "border-fg bg-surface"
      }`}
    >
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <CardTitle id="detection-heading" icon={EyeScanIcon}>
            การตรวจจับคน (AI)
          </CardTitle>
          <div role="status">
            {unknown ? (
              <InstrumentChip tone="unknown">ไม่ทราบสถานะ</InstrumentChip>
            ) : seen ? (
              <InstrumentChip tone="warn">พบคน</InstrumentChip>
            ) : (
              <InstrumentChip tone="off">ไม่พบคน</InstrumentChip>
            )}
          </div>
        </div>
        {/* WHY no bare dash when unknown: a lone "— คน" floating at the far edge read as broken data;
            the ไม่ทราบสถานะ pill (left) already carries the unknown state. */}
        {!unknown && (
          <p className={`text-4xl leading-none font-bold tabular-nums ${seen ? "text-warn" : "text-fg"}`}>
            {personCount}
            <span className="ml-1.5 text-sm font-bold text-muted">คน</span>
          </p>
        )}
      </div>
    </section>
  );
}
