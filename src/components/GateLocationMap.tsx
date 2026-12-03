"use client";

import { useEffect } from "react";
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

/* ── fix default marker icon in bundled environments (same fix as WaterGateMap) ── */
const iconRetinaUrl = "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png";
const iconUrl = "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png";
const shadowUrl = "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png";

// @ts-expect-error – internal Leaflet property
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({ iconRetinaUrl, iconUrl, shadowUrl });

/** Pan the view to a GPS fix the way a person expects: the pin stays centre, the zoom steps in once. */
function Recenter({ center }: { center: { lat: number; lng: number } }) {
  const map = useMap();
  useEffect(() => {
    map.setView([center.lat, center.lng], Math.max(map.getZoom(), 13));
  }, [map, center.lat, center.lng]);
  return null;
}

/** WHY: the picker mounts inside a Radix dialog whose open animation is still measuring; without
 *  invalidateSize the tiles render grey and click→latlng lands offset. */
function Sized() {
  const map = useMap();
  useEffect(() => {
    const fix = () => map.invalidateSize();
    const raf = requestAnimationFrame(fix);
    const t = setTimeout(fix, 260); // one frame plus one dialog-open duration
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
    };
  }, [map]);
  return null;
}

function ClickPicker({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onPick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

export type PickerPos = { lat: number; lng: number } | null;

/** The leaflet half of GateLocationPicker: one draggable pin, tap anywhere to move it. */
export default function GateLocationMap({
  center,
  marker,
  onPick,
}: {
  center: { lat: number; lng: number };
  marker: PickerPos;
  onPick: (lat: number, lng: number) => void;
}) {
  return (
    <MapContainer
      center={[center.lat, center.lng]}
      zoom={marker ? 13 : 6}
      fadeAnimation={false}
      scrollWheelZoom={false}
      // WHY scrollWheelZoom off: the picker lives inside a form; a scroll that zooms traps the wheel.
      style={{ height: "100%", width: "100%" }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <ClickPicker onPick={onPick} />
      <Recenter center={center} />
      <Sized />
      {marker && (
        <Marker
          position={[marker.lat, marker.lng]}
          draggable
          eventHandlers={{
            dragend: (e) => {
              const ll = (e.target as L.Marker).getLatLng();
              onPick(ll.lat, ll.lng);
            },
          }}
        />
      )}
    </MapContainer>
  );
}
