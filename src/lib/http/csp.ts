// WHY 'unsafe-eval' in dev only: React refresh / HMR evals code; never allowed in production.
// WHY tiles.openfreemap.org: MapLibre fetches vector tiles, glyphs and sprites from it (connect-src, img-src).
// WHY tile.openstreetmap.org in img-src: the Leaflet fallback map (no WebGL2) loads raster tiles from it.
// WHY blob: in worker-src/img-src: MapLibre can spawn blob workers and decode tiles/sprites to blob images.
const tiles = "https://tiles.openfreemap.org";
export function buildCsp(nonce: string, isProd = process.env.NODE_ENV === "production"): string {
  return [
  "default-src 'self'",
  `img-src 'self' data: blob: ${tiles} https://*.tile.openstreetmap.org`,
  `connect-src 'self' ${tiles}`,
  "worker-src 'self' blob:",
  "media-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  // WHY a nonce and no 'unsafe-inline': only scripts Next renders for this request may run inline.
  // WHY no 'strict-dynamic': it would ignore the host list, blocking the Cloudflare analytics beacon.
  `script-src 'self' 'nonce-${nonce}' https://static.cloudflareinsights.com${isProd ? "" : " 'unsafe-eval'"}`,
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'self'",
  "object-src 'none'",
].join("; ");
}
