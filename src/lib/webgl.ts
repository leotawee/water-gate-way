import { useSyncExternalStore } from "react";

let cached: boolean | null = null;

/** True when this browser can create a WebGL2 context (what MapLibre needs). Cached after the first call. */
export function hasWebGL2(): boolean {
  if (cached === null)
    cached = typeof document !== "undefined" && !!document.createElement("canvas").getContext("webgl2");
  return cached;
}

const subscribe = () => () => {};

/**
 * MapLibre when WebGL2 exists, the Leaflet fallback otherwise.
 * WHY the server answer is "yes": the page is server-rendered with the MapLibre slot, and hydration
 * must render the same slot; the client then re-renders with the real answer.
 */
export function useWebGL2(): boolean {
  return useSyncExternalStore(subscribe, hasWebGL2, () => true);
}
