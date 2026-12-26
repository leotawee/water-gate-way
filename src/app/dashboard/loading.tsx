/* Skeleton of the live dashboard's REAL shape (AppHeader, title row, receivedAt line, phone summary,
   camera strip, control rail, readings, water panel; same DOM order and lg placement) so the streamed
   content swaps in without a layout jump. Flat static blocks: no shimmer, no animation. */
const block = "rounded bg-surface-2";

export default function Loading() {
  return (
    <div role="status" aria-busy="true" className="flex min-h-dvh flex-col bg-bg">
      <span className="sr-only">กำลังโหลด</span>

      {/* White AppHeader (the shared chrome) */}
      <header className="flex h-14 items-center justify-between border-b border-border bg-surface px-4 sm:px-6">
        <div className={`${block} h-6 w-32`} />
        <div className={`${block} h-6 w-40`} />
      </header>

      <main className="mx-auto grid w-full max-w-[1680px] flex-1 grid-cols-1 content-start gap-6 px-4 pt-6 pb-12 sm:px-6 lg:grid-cols-[minmax(0,1fr)_420px] lg:px-8">
        {/* Title row: gate name + link pill + clock. Wraps at 320px like the live row. */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 lg:col-span-full lg:row-start-1">
          <div className="min-w-0 flex-1 basis-56 space-y-1.5">
            <div className={`${block} h-6 w-48`} />
            <div className={`${block} h-3 w-36`} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className={`${block} h-8 w-28`} />
            <div className={`${block} h-9 w-[5.5rem]`} />
          </div>
        </div>

        {/* receivedAt line */}
        <div className={`${block} h-4 w-60 lg:col-span-full lg:row-start-2`} />

        {/* Summary strip: phone and tablet only */}
        <div aria-hidden="true" className="divide-y divide-rule rounded-2xl border border-border bg-surface px-4 py-1 lg:hidden">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="flex items-center justify-between gap-3 py-2">
              <div className={`${block} h-4 w-16`} />
              <div className={`${block} h-6 w-24 rounded-full`} />
            </div>
          ))}
        </div>

        {/* Cameras: a horizontal swipe strip on phones, three tiles across from 640px */}
        <div className="min-w-0 lg:col-span-full lg:row-start-3">
          <div className="-mx-4 flex gap-4 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} aria-hidden="true" className="aspect-video basis-[88%] shrink-0 rounded-2xl bg-black sm:basis-auto" />
            ))}
          </div>
        </div>

        {/* Control rail: brand header, mode segment, four device rows with status line */}
        <aside aria-hidden="true" className="min-w-0 lg:col-start-2 lg:row-start-5">
          <div className="overflow-hidden rounded-2xl border border-border bg-surface">
            <div className="bg-brand px-5 py-3.5">
              <div className={`${block} h-5 w-24 bg-white/15`} />
            </div>
            <div className="border-b border-rule px-5 py-4">
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-surface-2 p-1">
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
                    <div className={`${block} h-5 w-16 rounded-full`} />
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    <div className={`${block} h-11`} />
                    <div className={`${block} h-11`} />
                  </div>
                  <div className={`${block} mt-1.5 h-5 w-36`} />
                </div>
              ))}
            </div>
          </div>
        </aside>

        {/* Readings: AI count, tall electric tile, floats + wire-break in one cell (same placement as the live grid) */}
        <section aria-hidden="true" className="min-w-0 lg:col-span-full lg:row-start-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,4fr)_minmax(0,6fr)] lg:grid-rows-[auto_1fr]">
            <div className="rounded-2xl border border-border bg-surface p-5 lg:col-start-2 lg:row-start-1">
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-2">
                  <div className={`${block} h-4 w-28`} />
                  <div className={`${block} h-6 w-20 rounded-full`} />
                </div>
                <div className={`${block} h-9 w-14`} />
              </div>
            </div>
            <div className="min-w-0 rounded-2xl border border-border bg-surface p-5 lg:col-start-1 lg:row-span-2 lg:row-start-1">
              <div className={`${block} h-4 w-24`} />
              <div className="mt-3 space-y-2">
                {Array.from({ length: 7 }, (_, j) => (
                  <div key={j} className="flex items-center justify-between gap-4">
                    <div className={`${block} h-4 w-20`} />
                    <div className={`${block} h-4 w-12`} />
                  </div>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:col-start-2 lg:row-start-2">
              {[0, 1].map((k) => (
                <div key={k} className="rounded-2xl border border-border bg-surface p-5">
                  <div className={`${block} h-4 w-24`} />
                  <div className="mt-3 space-y-2">
                    {Array.from({ length: 3 }, (_, j) => (
                      <div key={j} className="flex items-center justify-between gap-4">
                        <div className={`${block} h-4 w-20`} />
                        <div className={`${block} h-4 w-12`} />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Water level beside the 420px control rail from lg; stretches to the rail's height */}
        <div className="flex min-w-0 flex-col lg:col-start-1 lg:row-start-5">
          <section aria-hidden="true" className="flex flex-1 flex-col rounded-2xl border border-border bg-surface p-5 sm:p-6">
            <div className={`${block} mb-4 h-5 w-20`} />
            <div className="grid flex-1 grid-cols-1 gap-6 md:grid-cols-[auto_minmax(0,1fr)]">
              <div className={`${block} h-60 w-[72px]`} />
              <div className={`${block} h-60 min-w-0`} />
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
