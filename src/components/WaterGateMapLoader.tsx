"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import type { Gate } from "@/lib/gates";
import { useWebGL2 } from "@/lib/webgl";

const loading = () => (
  <div className="h-full w-full flex items-center justify-center bg-bg">
    <div className="flex flex-col items-center gap-3">
      <div className="size-8 rounded-full border-2 border-muted border-t-transparent animate-spin" />
      <span className="text-sm text-muted">กำลังโหลดแผนที่…</span>
    </div>
  </div>
);

// WHY two maps, loaded on demand: MapLibre needs WebGL2, which browsers without GPU access (common
// on Linux) do not have; there Leaflet draws the same pins over raster tiles. Machines with WebGL2
// never download Leaflet; a no-WebGL machine may still start loading the MapLibre chunk during
// hydration, because the first client render must match the server's slot (see useWebGL2).
const WaterGateMap = dynamic(() => import("@/components/WaterGateMap"), { ssr: false, loading });
const WaterGateMapFallback = dynamic(() => import("@/components/WaterGateMapFallback"), {
  ssr: false,
  loading,
});

export default function WaterGateMapLoader({ gates }: { gates: Gate[] }) {
  const router = useRouter();
  const Map = useWebGL2() ? WaterGateMap : WaterGateMapFallback;
  // WHY anim-fade-in: the spinner -> map swap is a full replacement; a one-shot 180 ms fade
  // softens the handoff without touching the documented tile fadeAnimation fix.
  return (
    <div className="anim-fade-in h-full w-full">
      <Map gates={gates} onOpen={(id) => router.push(`/dashboard?gate=${encodeURIComponent(id)}`)} />
    </div>
  );
}
