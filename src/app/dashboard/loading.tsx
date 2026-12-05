/* Skeleton of the live dashboard's REAL shape in the instrument world (AppHeader, title row,
   receivedAt line, framed camera modules, readings grid, MOD-08 water panel, 420px control
   rail) so the streamed content swaps in without a layout jump. Flat static blocks: no
   shimmer, no animation. */
const block = "bg-surface-2";
const frame = "border-2 border-fg bg-surface";

export default function Loading() {
  return (
    <div role="status" aria-busy="true" className="flex min-h-dvh flex-col bg-bg">
      <span className="sr-only">กำลังโหลด</span>

      {/* White AppHeader (the shared chrome) */}
      <header className="flex h-14 items-center justify-between border-b border-border bg-surface px-4 sm:px-6">
        <div className={`${block} h-6 w-32`} />
        <div className={`${block} h-6 w-40`} />
      </header>

      <main className="mx-auto w-full max-w-[1680px] flex-1 space-y-6 px-4 pt-6 pb-12 sm:px-6 lg:px-8">
        {/* Title row: gate name + link chip + clock */}
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className={`${block} h-6 w-48`} />
            <div className={`${block} h-3 w-36`} />
          </div>
          <div className="flex items-center gap-2">
            <div className={`${block} h-8 w-28 border border-fg`} />
            <div className={`${block} h-8 w-24 border border-fg`} />
          </div>
        </div>

        {/* receivedAt line */}
        <div className={`${block} h-4 w-60`} />

        {/* Cameras: three framed modules with ink strips, from 640px (phones stack) */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {["MOD-01", "MOD-02", "MOD-03"].map((code) => (
            <div key={code} aria-hidden="true" className={`overflow-hidden ${frame}`}>
              <div className="flex h-8 items-center gap-2 bg-fg px-3">
                <div className={`${block} h-3 w-24 bg-white/20`} />
              </div>
              <div className="aspect-video bg-black" />
            </div>
          ))}
        </div>

        {/* Readings: AI panel, tall electric module, floats + wire-break (same placement as the live grid) */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,4fr)_minmax(0,6fr)] lg:grid-rows-[auto_1fr]">
          <section aria-hidden="true" className={`${frame} p-5 lg:col-start-2 lg:row-start-1`}>
            <div className="flex items-center justify-between gap-4">
              <div className="space-y-2">
                <div className={`${block} h-4 w-28`} />
                <div className={`${block} h-6 w-20`} />
              </div>
              <div className={`${block} h-9 w-14`} />
            </div>
          </section>
          {["electric", "floats", "wire"].map((k, i) => (
            <section
              key={k}
              aria-hidden="true"
              className={`${frame} p-5 ${
                i === 0 ? "flex h-full min-w-0 flex-col lg:col-start-1 lg:row-span-2 lg:row-start-1" : "hidden md:block lg:col-start-2 lg:row-start-2"
              }`}
            >
              <div className={`${block} h-4 w-24`} />
              <div className="mt-3 space-y-2">
                {Array.from({ length: i === 0 ? 7 : 3 }, (_, j) => (
                  <div key={j} className={`${block} h-8 w-full`} />
                ))}
              </div>
            </section>
          ))}
        </div>

        {/* MOD-08 water panel + control rail from lg */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
          <section aria-hidden="true" className={`overflow-hidden ${frame}`}>
            <div className="flex h-10 items-center gap-2 bg-fg px-4">
              <div className={`${block} h-3 w-28 bg-white/20`} />
            </div>
            <div className="p-5 sm:p-6">
              <div className={`${block} mb-4 h-5 w-20`} />
              <div className="grid grid-cols-1 gap-8 md:grid-cols-[auto_minmax(0,1fr)]">
                <div className={`${block} h-60 w-[72px]`} />
                <div className={`${block} h-60 min-w-0`} />
              </div>
            </div>
          </section>

          {/* Control rail: brand header, framed mode segment, four device rows */}
          <aside aria-hidden="true" className="min-w-0">
            <div className={`overflow-hidden ${frame}`}>
              <div className="bg-brand px-5 py-3.5">
                <div className={`${block} h-5 w-24 bg-white/15`} />
              </div>
              <div className="border-b border-rule px-5 py-4">
                <div className="grid grid-cols-3 gap-1 border border-fg bg-surface p-1">
                  {Array.from({ length: 3 }, (_, i) => (
                    <div key={i} className="h-12" />
                  ))}
                </div>
              </div>
              <div className="divide-y divide-rule px-5">
                {Array.from({ length: 4 }, (_, i) => (
                  <div key={i} className="py-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className={`${block} h-5 w-24`} />
                      <div className={`${block} h-5 w-16`} />
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-2">
                      <div className={`${block} h-11 border border-fg`} />
                      <div className={`${block} h-11 border border-fg`} />
                    </div>
                    <div className={`${block} mt-1.5 h-5 w-36`} />
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
