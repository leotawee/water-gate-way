"use client";

import dynamic from "next/dynamic";
import { useCallback, useId, useMemo, useState } from "react";
import { CompassIcon } from "@solar-icons/react/linear/compass";
import { DangerCircleIcon } from "@solar-icons/react/linear/danger-circle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useWebGL2 } from "@/lib/webgl";

const loading = () => (
  <div className="h-full w-full">
    <div className="flex h-full items-center justify-center">
      <div className="size-8 rounded-full border-2 border-muted border-t-transparent animate-spin" aria-hidden="true" />
    </div>
    <span className="sr-only">กำลังโหลดแผนที่…</span>
  </div>
);
// WHY two maps: MapLibre needs WebGL2; browsers without GPU access get the Leaflet version.
const GateLocationMap = dynamic(() => import("./GateLocationMap"), { ssr: false, loading });
const GateLocationMapFallback = dynamic(() => import("./GateLocationMapFallback"), {
  ssr: false,
  loading,
});

const THAILAND = { lat: 15.1, lng: 101.0 };

/** Six decimals fixed: inputs and the readout never fight over float noise. */
const round6 = (n: number) => Number(n.toFixed(6));

/**
 * Pick a gate position: tap the map, drag the pin, use the device GPS, or type the numbers.
 * WHY the inputs keep the real `lat`/`lng` names: the server action contract is untouched —
 * the picker is only a friendlier way to fill the same two fields.
 */
export default function GateLocationPicker({ lat, lng }: { lat?: number; lng?: number }) {
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(
    lat !== undefined && lng !== undefined ? { lat: round6(lat), lng: round6(lng) } : null,
  );
  const uid = useId();
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const set = useCallback((lat: number, lng: number) => {
    setPos({ lat: round6(lat), lng: round6(lng) });
    setGeoError(null);
  }, []);

  const useHere = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setGeoError("อุปกรณ์นี้ไม่มี GPS");
      return;
    }
    setLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLocating(false);
        set(p.coords.latitude, p.coords.longitude);
      },
      () => {
        setLocating(false);
        setGeoError("หาตำแหน่งไม่ได้ ลองแตะบนแผนที่แทน");
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }, [set]);

  const center = useMemo(() => pos ?? THAILAND, [pos]);
  const Map = useWebGL2() ? GateLocationMap : GateLocationMapFallback;

  return (
    <>
      {/* WHY a fragment: GateFields owns the grid, so on a wide dialog the map takes the whole left
          column and every control stacks on the right; on a phone they simply flow in this order. */}
      <div
        role="group"
        aria-label="แผนที่เลือกพิกัด"
        className="anim-fade-in h-56 overflow-hidden rounded-md border border-control lg:col-start-1 lg:row-span-4 lg:row-start-1 lg:h-auto lg:min-h-[22rem]"
      >
        <Map center={center} marker={pos} onPick={set} />
      </div>

      <div className="grid gap-2 lg:col-start-2">
        <Label>
          พิกัด <span className="font-normal text-muted">(แตะบนแผนที่วางหมุด)</span>
        </Label>
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor={`${uid}-lat`} className="text-sm">
              ละติจูด
            </Label>
            <Input
              id={`${uid}-lat`}
              name="lat"
              type="number"
              inputMode="decimal"
              step="any"
              min={-90}
              max={90}
              required
              value={pos?.lat ?? ""}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (e.target.value !== "" && Number.isFinite(v)) set(v, pos?.lng ?? THAILAND.lng);
              }}
              className="w-36 tabular-nums"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${uid}-lng`} className="text-sm">
              ลองจิจูด
            </Label>
            <Input
              id={`${uid}-lng`}
              name="lng"
              type="number"
              inputMode="decimal"
              step="any"
              min={-180}
              max={180}
              required
              value={pos?.lng ?? ""}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (e.target.value !== "" && Number.isFinite(v)) set(pos?.lat ?? THAILAND.lat, v);
              }}
              className="w-36 tabular-nums"
            />
          </div>
        </div>
        <Button type="button" variant="outline" onClick={useHere} disabled={locating} className="w-fit gap-2">
          <CompassIcon className="size-4" aria-hidden="true" />
          {locating ? "กำลังหาตำแหน่ง…" : "ใช้ตำแหน่งปัจจุบัน"}
        </Button>
        {geoError && (
          <p role="alert" className="flex items-center gap-1.5 text-sm text-warn">
            <DangerCircleIcon className="size-4 shrink-0" aria-hidden="true" />
            {geoError}
          </p>
        )}
      </div>
    </>
  );
}
