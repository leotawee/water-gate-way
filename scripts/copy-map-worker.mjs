// WHY: maplibre-gl 6 starts its worker from a file URL. Bundlers rewrite that URL and the worker fails to load ("Worker failed to load"). The two worker files are copied into public/ so the map can point at plain URLs. Runs before dev and build.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const dist = join(
  dirname(createRequire(import.meta.url).resolve("maplibre-gl/package.json")),
  "dist",
);
mkdirSync("public/maplibre", { recursive: true });
for (const f of ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"])
  copyFileSync(join(dist, f), join("public/maplibre", f));
