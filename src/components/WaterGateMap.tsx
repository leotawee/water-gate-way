"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Gate } from "@/lib/gates";
import "@/lib/map";


/**
 * OpenMapTiles vector map (OpenFreeMap hosting — OSM data, no key), styled by public/map/style.json
 * (the softened "Liberty" variant from the cnx-crosswalk monitor: low-saturation greys so the gate
 * pins lead). The viewport is clamped to Thailand — panning and zooming out cannot leave the
 * service area.
 */
const THAILAND_BOUNDS: [number, number, number, number] = [97.3, 5.5, 105.8, 20.6];
const STYLE_URL = "/map/style.json";
const CENTER: [number, number] = [100.99, 15.1];

/** Builds one popup with the old Leaflet content: name, location, dashboard button.
 *  WHY DOM API + textContent everywhere: gate names are admin-entered DB data — innerHTML would
 *  be a stored-XSS sink. */
function buildPopup(gate: Gate & { location?: string }, onOpen: () => void): HTMLElement {
  const root = document.createElement("div");
  root.className = "wg-popup";

  const name = document.createElement("div");
  name.className = "text-sm font-bold text-fg";
  name.textContent = gate.name;
  root.append(name);

  if (gate.location) {
    const location = document.createElement("div");
    location.className = "mt-0.5 text-xs text-muted";
    location.textContent = gate.location;
    root.append(location);
  }

  const open = document.createElement("button");
  open.type = "button";
  open.textContent = "เปิดแดชบอร์ด";
  open.addEventListener("click", onOpen);
  root.append(open);

  return root;
}

/** Same pin grammar as the old Leaflet build: device state in tone, a real touch target. */
function createPin(gate: Gate & { location?: string }): HTMLElement {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "wg-pin";
  el.setAttribute(
    "aria-label",
    `${gate.name} เปิดแดชบอร์ด${gate.hasDevice ? "" : " (ยังไม่ติดตั้งอุปกรณ์)"}`,
  );
  const body = document.createElement("span");
  body.className = `wg-pin-body ${gate.hasDevice ? "wg-pin-on" : "wg-pin-off"}`;
  const label = document.createElement("span");
  label.className = "wg-pin-name";
  label.textContent = gate.name;
  el.append(body, label);
  return el;
}

export default function WaterGateMap({ gates }: { gates: (Gate & { location?: string })[] }) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const pinsRef = useRef<maplibregl.Marker[]>([]);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const fittedRef = useRef(false);
  const [failed, setFailed] = useState(false);

  // WHY key-based memo: the map landing re-renders with search params; pins rebuild only when the
  // gate roster or a pin's coordinates actually change.
  const rosterKey = useMemo(
    () => gates.map((g) => `${g.id}:${g.lat},${g.lng}`).join("|"),
    [gates],
  );

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: STYLE_URL,
        center: CENTER,
        zoom: 5.8,
        maxBounds: THAILAND_BOUNDS,
        minZoom: 5,
        maxZoom: 17,
        attributionControl: { compact: true },
        fadeDuration: 0,
      });
    } catch (e) {
      // WHY: MapLibre throws GPUInitializationError when the browser has no WebGL2 — the gate list
      // beside the map must keep working instead of the whole page hitting the error boundary.
      console.error("[map] WebGL unavailable:", e);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the outcome is only known here, after the constructor ran.
      setFailed(true);
      return;
    }
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.on("error", (e) => console.error("[map] style/tile error:", e?.error?.message ?? "unknown"));

    return () => {
      popupRef.current?.remove();
      for (const m of pinsRef.current) m.remove();
      pinsRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Fit once to the gates on first load; later pushes must not move the map under the user.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || fittedRef.current || gates.length === 0) return;
    const fit = () => {
      if (fittedRef.current) return;
      fittedRef.current = true;
      if (gates.length === 1) {
        map.jumpTo({ center: [gates[0].lng, gates[0].lat], zoom: 13 });
        return;
      }
      const lngs = gates.map((g) => g.lng);
      const lats = gates.map((g) => g.lat);
      map.fitBounds(
        [
          [Math.min(...lngs), Math.min(...lats)],
          [Math.max(...lngs), Math.max(...lats)],
        ],
        { padding: 60, maxZoom: 16, duration: 0 },
      );
    };
    if (map.isStyleLoaded()) fit();
    else map.once("load", fit);
  }, [gates]);

  // Rebuild the DOM pins when the roster changes. WHY DOM markers: each pin is a labelled,
  // focusable button — a real touch target, not a canvas dot.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const attach = () => {
      popupRef.current?.remove();
      for (const m of pinsRef.current) m.remove();
      pinsRef.current = gates.map((g) => {
        const marker = new maplibregl.Marker({ element: createPin(g), anchor: "bottom" }).setLngLat([
          g.lng,
          g.lat,
        ]);
        marker.getElement().addEventListener("click", () => {
          popupRef.current?.remove();
          popupRef.current = new maplibregl.Popup({ offset: 24, closeButton: true })
            .setLngLat([g.lng, g.lat])
            .setDOMContent(buildPopup(g, () => router.push(`/dashboard?gate=${encodeURIComponent(g.id)}`)))
            .addTo(map);
        });
        return marker.addTo(map);
      });
    };
    if (map.isStyleLoaded()) attach();
    else map.once("load", attach);
  }, [rosterKey, gates, router]);

  if (failed)
    return (
      <div
        role="status"
        className="flex h-full w-full items-center justify-center bg-bg px-6 text-center text-sm text-muted"
      >
        เบราว์เซอร์นี้ไม่รองรับแผนที่ เลือกประตูน้ำจากรายการได้ตามปกติ
      </div>
    );
  return <div ref={containerRef} className="wg-map h-full w-full" />;
}
