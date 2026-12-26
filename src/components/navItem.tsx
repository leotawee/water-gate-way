/** Shared look of every app-bar item: icon over a short word on a phone, side by side from sm. */
export const NAV_ITEM =
  "inline-flex min-h-11 min-w-11 flex-col items-center justify-center gap-0.5 rounded-md px-1 text-xs whitespace-nowrap transition-colors duration-(--dur-fast) sm:flex-row sm:gap-1.5 sm:px-3 sm:text-sm";

/** The item's visible word. `short` replaces it on a phone, where the full word would not fit;
 *  the control keeps the full word as its accessible name. */
export function NavLabel({ label, short }: { label: string; short?: string }) {
  if (!short) return label;
  return (
    <>
      <span className="sm:hidden">{short}</span>
      <span className="hidden sm:inline">{label}</span>
    </>
  );
}
