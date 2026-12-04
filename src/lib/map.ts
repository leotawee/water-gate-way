import { setWorkerUrl } from "maplibre-gl";

// WHY: maplibre-gl 6 starts its worker from a file URL; bundlers rewrite it and the worker dies
// ("Worker failed to load"). The predev/prebuild script copies the worker into public/ so this is
// a plain URL (same fix as the cnx-crosswalk monitor). Import this module before creating a Map.
setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
