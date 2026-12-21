"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { PickerCenter, PickerPos } from "@/components/GateLocationMap";

/** The picker map for browsers without WebGL2 (Leaflet instead of MapLibre): one draggable pin,
 *  tap anywhere to move it. Same Thailand clamp and zoom control as GateLocationMap. */
const THAILAND_BOUNDS: L.LatLngBoundsLiteral = [
  [5.5, 97.3],
  [20.6, 105.8],
];

export default function GateLocationMapFallback({
  center,
  marker,
  onPick,
}: {
  center: PickerCenter;
  marker: PickerPos;
  onPick: (lat: number, lng: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const pinRef = useRef<L.Marker | null>(null);
  // WHY a ref: the map is created once; the latest onPick must stay reachable from its handlers.
  const onPickRef = useRef(onPick);
  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);
  const readyRef = useRef(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [center.lat, center.lng],
      zoom: marker ? 13 : 6,
      maxBounds: THAILAND_BOUNDS,
      minZoom: 5,
      maxZoom: 17,
      zoomControl: false,
      fadeAnimation: false,
    });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);
    L.control.zoom({ position: "topright" }).addTo(map);
    map.on("click", (e) => onPickRef.current(e.latlng.lat, e.latlng.lng));
    map.whenReady(() => {
      readyRef.current = true;
      map.invalidateSize();
    });

    // WHY resize after mount + one animation window: the picker mounts inside a Radix dialog whose
    // open animation is still measuring — without it the tiles render grey and the click lands offset.
    const raf = requestAnimationFrame(() => map.invalidateSize());
    const timer = setTimeout(() => map.invalidateSize(), 300);
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(containerRef.current);
    mapRef.current = map;

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      pinRef.current = null;
      readyRef.current = false;
    };
    // WHY empty deps: one map per mount; center/marker/pick updates flow through the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!marker) {
      pinRef.current?.remove();
      pinRef.current = null;
      return;
    }
    if (!pinRef.current) {
      // WHY a DOM pin: Leaflet's default marker is a PNG on a CDN the CSP does not allow.
      const el = document.createElement("span");
      el.className = "wg-picker-pin";
      const icon = L.divIcon({ html: el, className: "", iconSize: [18, 18], iconAnchor: [9, 9] });
      // WHY keyboard: false: an unnamed dot must not become a tab stop; the lat/lng inputs are the keyboard path.
      const pin = L.marker([marker.lat, marker.lng], { icon, draggable: true, keyboard: false }).addTo(map);
      pin.on("dragend", () => {
        const ll = pin.getLatLng();
        onPickRef.current(ll.lat, ll.lng);
      });
      pinRef.current = pin;
      return;
    }
    pinRef.current.setLatLng([marker.lat, marker.lng]);
  }, [marker]);

  // WHY gated on ready: the initial center is already set on the map; only later fixes (GPS) pan.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    map.setView([center.lat, center.lng], Math.max(map.getZoom(), 13));
  }, [center]);

  return <div ref={containerRef} className="wg-map h-full w-full" />;
}
