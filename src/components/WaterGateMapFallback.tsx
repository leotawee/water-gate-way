"use client";

import { useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Gate } from "@/lib/gates";
import { buildPopup, createPin } from "@/components/gatePin";

/**
 * The home map for browsers without WebGL2: Leaflet draws DOM markers and raster tiles, so it needs
 * no GPU. Same pins, popup, fit-to-gates and Thailand clamp as WaterGateMap (MapLibre).
 */
const THAILAND_BOUNDS: L.LatLngBoundsLiteral = [
  [5.5, 97.3],
  [20.6, 105.8],
];
const CENTER: L.LatLngLiteral = { lat: 15.1, lng: 100.99 };

export default function WaterGateMapFallback({
  gates,
  onOpen,
}: {
  gates: (Gate & { location?: string })[];
  onOpen: (gateId: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<L.Marker[]>([]);
  const fittedRef = useRef(false);
  // WHY a ref: the map is created once; the latest onOpen must stay reachable from the pin handlers.
  const onOpenRef = useRef(onOpen);
  useEffect(() => {
    onOpenRef.current = onOpen;
  }, [onOpen]);

  const rosterKey = useMemo(
    () => gates.map((g) => `${g.id}:${g.lat},${g.lng}`).join("|"),
    [gates],
  );

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: CENTER,
      zoom: 5.8,
      maxBounds: THAILAND_BOUNDS,
      minZoom: 5,
      maxZoom: 17,
      zoomControl: false,
      // WHY: tiles fading in after a programmatic view change stay at opacity 0 (blank map).
      fadeAnimation: false,
    });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);
    L.control.zoom({ position: "topright" }).addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markersRef.current = [];
    };
  }, []);

  // Rebuild the pins when the roster changes; fit to them once, never move the map under the user.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || gates.length === 0) return;
    for (const m of markersRef.current) m.remove();
    markersRef.current = gates.map((g) => {
      // WHY a DOM pin: Leaflet's default marker is a PNG on a CDN the CSP does not allow.
      const el = createPin(g);
      const icon = L.divIcon({ html: el, className: "", iconSize: [18, 26], iconAnchor: [9, 26] });
      // WHY bindPopup, not a DOM click listener: Leaflet closes an unbound popup on the map's
      // preclick that bubbles up from the marker; a popup bound to the marker is left open.
      // WHY keyboard: false: the DOM pin inside is the focusable, named button; Leaflet's wrapper
      // would otherwise add a second, unnamed tab stop.
      return L.marker([g.lat, g.lng], { icon, keyboard: false })
        .bindPopup(buildPopup(g, () => onOpenRef.current(g.id)), { offset: [0, -26] })
        .addTo(map);
    });
    if (!fittedRef.current) {
      fittedRef.current = true;
      if (gates.length === 1) map.setView([gates[0].lat, gates[0].lng], 13);
      else
        map.fitBounds(L.latLngBounds(gates.map((g) => L.latLng(g.lat, g.lng))), {
          padding: [60, 60],
          maxZoom: 16,
        });
    }
  }, [rosterKey, gates]);

  return <div ref={containerRef} className="wg-map h-full w-full" />;
}
