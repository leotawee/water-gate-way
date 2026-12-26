import StatePill from "@/components/StatePill";
import type { GateStatus } from "@/lib/telemetry/parseStatus";
import { summarize, type Item } from "./summary";

/** Phone and tablet only: the answer to "is the gate OK?" before any scrolling. */
export default function SummaryStrip({ status, stale }: { status: GateStatus | null; stale: boolean }) {
  const { level, wire, pumps } = summarize(status, stale);

  return (
    <section
      aria-labelledby="summary-heading"
      className="min-w-0 rounded-2xl border border-border bg-surface px-4 py-1 lg:hidden"
    >
      <h2 id="summary-heading" className="sr-only">
        สรุปสถานะ
      </h2>
      {/* WHY: rows, not columns: the pill labels do not fit three across on a 320px screen. */}
      <dl className="divide-y divide-rule">
        <Row label="ระดับน้ำ" item={level} value={level.value} />
        <Row label="สายขาด" item={wire} />
        <Row label="ปั๊ม" item={pumps} />
      </dl>
    </section>
  );
}

function Row({ label, item, value }: { label: string; item: Item; value?: string | null }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="flex min-w-0 flex-wrap items-center justify-end gap-2">
        {value ? <span className="text-base font-bold text-fg tabular-nums">{value}</span> : null}
        <StatePill tone={item.tone}>{item.label}</StatePill>
      </dd>
    </div>
  );
}
