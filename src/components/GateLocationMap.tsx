"use client";

import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import "@/lib/map";
import "maplibre-gl/dist/maplibre-gl.css";

const THAILAND_BOUNDS: [number, number, number, number] = [97.3, 5.5, 105.8, 20.6];
const STYLE_URL = "/map/style.json";

export type PickerPos = { lat: number; lng: number } | null;
type PickerCenter = { lat: number; lng: number };

/** The leaflet-free half of GateLocationPicker: one draggable pin, tap anywhere to move it.
 *  Same OpenMapTiles style and Thailand clamp as the public map. */
export default function GateLocationMap({
  center,
  marker,
  onPick,
}: {
  center: PickerCenter;
  marker: PickerPos;
  onPick: (lat: number, lng: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const pinRef = useRef<maplibregl.Marker | null>(null);
  // WHY refs for the callbacks: the map is created once; the latest onPick must be reachable
  // from its event handlers without re-creating the map on every parent render.
  const onPickRef = useRef(onPick);
  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);
  const readyRef = useRef(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: STYLE_URL,
      center: [center.lng, center.lat],
      zoom: marker ? 13 : 6,
      maxBounds: THAILAND_BOUNDS,
      minZoom: 5,
      maxZoom: 17,
      attributionControl: { compact: true },
      // WHY scrollZoom off: the picker lives inside a form; a scroll that zooms traps the wheel.
      scrollZoom: false,
      fadeDuration: 0,
    });
    mapRef.current = map;
    map.on("click", (e) => onPickRef.current(e.lngLat.lat, e.lngLat.lng));
    map.on("error", (e) => console.error("[picker map] error:", e?.error?.message ?? "unknown"));

    // WHY resize after mount + one animation window: the picker mounts inside a Radix dialog
    // whose open animation is still measuring — without it tiles render grey and click→lngLat
    // lands offset.
    const raf = requestAnimationFrame(() => map.resize());
    const timer = setTimeout(() => map.resize(), 300);
    map.once("load", () => {
      readyRef.current = true;
      map.resize();
    });

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      pinRef.current?.remove();
      map.remove();
      mapRef.current = null;
      readyRef.current = false;
    };
    // WHY empty deps: one map per mount; center/marker/pick updates flow through the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tap-to-pick needs the pin element only after a pick; create lazily and keep it draggable.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    if (!marker) {
      pinRef.current?.remove();
      pinRef.current = null;
      return;
    }
    const attach = () => {
      if (!pinRef.current) {
        pinRef.current = new maplibregl.Marker({ draggable: true, anchor: "bottom" })
          .setLngLat([marker.lng, marker.lat])
          .addTo(map);
        pinRef.current.on("dragend", () => {
          const ll = pinRef.current?.getLngLat();
          if (ll) onPickRef.current(ll.lat, ll.lng);
        });
        return;
      }
      pinRef.current.setLngLat([marker.lng, marker.lat]);
    };
    if (readyRef.current) attach();
    else map.once("load", attach);
  }, [marker]);

  // WHY: a GPS fix pans the view and steps the zoom in once, pin staying centre.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    map.easeTo({ center: [center.lng, center.lat], zoom: Math.max(map.getZoom(), 13), duration: 600 });
  }, [center]);

  return <div ref={containerRef} className="h-full w-full" />;
}
