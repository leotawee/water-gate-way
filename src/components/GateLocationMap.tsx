"use client";

import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "@/lib/map";
import "maplibre-gl/dist/maplibre-gl.css";

const THAILAND_BOUNDS: [number, number, number, number] = [97.3, 5.5, 105.8, 20.6];
const STYLE_URL = "/map/style.json";
const PIN_COLOR = "#3860b0";

export type PickerPos = { lat: number; lng: number } | null;
export type PickerCenter = { lat: number; lng: number };

/** The map half of GateLocationPicker: one draggable pin, tap anywhere to move it.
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
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: STYLE_URL,
        center: [center.lng, center.lat],
        zoom: marker ? 13 : 6,
        maxBounds: THAILAND_BOUNDS,
        minZoom: 5,
        maxZoom: 17,
        attributionControl: { compact: true },
        fadeDuration: 0,
      });
    } catch (e) {
      // WHY: MapLibre throws GPUInitializationError when the browser has no WebGL2 — the admin keeps
      // the lat/lng inputs instead of the whole admin page hitting the error boundary.
      console.error("[picker map] WebGL unavailable:", e);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the outcome is only known here, after the constructor ran.
      setFailed(true);
      return;
    }
    mapRef.current = map;
    // WHY: a pin picker needs a way to zoom without a wheel or pinch (the dialog had none), and a
    // rotated map only confuses "tap to place".
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.dragRotate.disable();
    map.touchZoomRotate.disableRotation();
    map.on("click", (e) => onPickRef.current(e.lngLat.lat, e.lngLat.lng));
    map.on("error", (e) => console.error("[picker map] error:", e?.error?.message ?? "unknown"));

    // WHY resize after mount + one animation window: the picker mounts inside a Radix dialog
    // whose open animation is still measuring — without it tiles render grey and click→lngLat
    // lands offset. ResizeObserver also covers the dialog's two-column reflow.
    const raf = requestAnimationFrame(() => map.resize());
    const timer = setTimeout(() => map.resize(), 300);
    const ro = new ResizeObserver(() => map.resize());
    ro.observe(containerRef.current);
    map.once("load", () => {
      readyRef.current = true;
      map.resize();
    });

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      ro.disconnect();
      pinRef.current?.remove();
      pinRef.current = null;
      map.remove();
      mapRef.current = null;
      readyRef.current = false;
    };
    // WHY empty deps: one map per mount; center/marker/pick updates flow through the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // WHY no load gate: a Marker can be added before the style loads. Gating it on `load` left the
  // gate's saved pin missing when the dialog opened with coordinates (the effect ran once, early).
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!marker) {
      pinRef.current?.remove();
      pinRef.current = null;
      return;
    }
    if (!pinRef.current) {
      const pin = new maplibregl.Marker({ draggable: true, anchor: "bottom", color: PIN_COLOR })
        .setLngLat([marker.lng, marker.lat])
        .addTo(map);
      pin.on("dragend", () => {
        const ll = pin.getLngLat();
        onPickRef.current(ll.lat, ll.lng);
      });
      pinRef.current = pin;
      return;
    }
    pinRef.current.setLngLat([marker.lng, marker.lat]);
  }, [marker]);

  // WHY: a GPS fix pans the view and steps the zoom in once, pin staying centre. Skipped until the
  // first load so the initial center (already set on the map) is not animated.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    map.easeTo({ center: [center.lng, center.lat], zoom: Math.max(map.getZoom(), 13), duration: 600 });
  }, [center]);

  if (failed)
    return (
      <div
        role="status"
        className="flex h-full w-full items-center justify-center bg-bg px-6 text-center text-sm text-muted"
      >
        เบราว์เซอร์นี้ไม่รองรับแผนที่ กรอกพิกัดในช่องละติจูดและลองจิจูดได้เลย
      </div>
    );
  return <div ref={containerRef} className="h-full w-full" />;
}
