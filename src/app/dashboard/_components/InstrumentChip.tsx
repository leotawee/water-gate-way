import type { ReactNode } from "react";

/** Square status chip for the instrument world (DESIGN.md "Instrument world"): solid fill,
 *  1px ink border, radius 0 — the dashboard replacement for the rounded StatePill.
 *  The word + dot grammar carries over (colour never alone); dots stay round (signal LEDs).
 *  Tones per the world spec: on = solid green/white, danger = solid red/white,
 *  warn = industrial amber/ink, unknown = surface-2/muted, off = surface-2/ink. */
export type ChipTone = "on" | "off" | "warn" | "danger" | "unknown";

const TONE: Record<Exclude<ChipTone, "unknown">, { chip: string; dot: string }> = {
  on: { chip: "bg-on text-white", dot: "bg-white" },
  off: { chip: "bg-surface-2 text-fg", dot: "bg-fg" },
  warn: { chip: "bg-instr-warn text-fg", dot: "bg-fg" },
  danger: { chip: "bg-danger text-white", dot: "bg-white" },
};

export default function InstrumentChip({ tone, children }: { tone: ChipTone; children: ReactNode }) {
  const t =
    tone === "unknown"
      ? { chip: "bg-surface-2 text-muted", dot: "border-[1.5px] border-muted" }
      : TONE[tone];
  return (
    <span className={`instr-chip ${t.chip}`}>
      <span aria-hidden="true" className={`size-2 shrink-0 rounded-none ${t.dot}`} />
      {children}
    </span>
  );
}
