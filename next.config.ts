import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";

// TECH DEBT: 'unsafe-inline' for scripts (Next inlines bootstrap/RSC payload scripts) until a nonce-based CSP is wired.
// WHY 'unsafe-eval' in dev only: React refresh / HMR evals code; never allowed in production.
// WHY tiles.openfreemap.org: MapLibre fetches vector tiles, glyphs and sprites from it (connect-src, img-src).
// WHY tile.openstreetmap.org in img-src: the Leaflet fallback map (no WebGL2) loads raster tiles from it.
// WHY blob: in worker-src/img-src: MapLibre can spawn blob workers and decode tiles/sprites to blob images.
const tiles = "https://tiles.openfreemap.org";
const csp = [
  "default-src 'self'",
  `img-src 'self' data: blob: ${tiles} https://*.tile.openstreetmap.org`,
  `connect-src 'self' ${tiles}`,
  "worker-src 'self' blob:",
  "media-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"}`,
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  // WHY: the deployable is a Docker image (deploy/pull/); standalone emits .next/standalone with only the
  // traced prod runtime files, so the image needs no node_modules copy and no npm on the droplet.
  // headers() (CSP etc.) still apply: they are served by the standalone server like any other Next start.
  output: "standalone",
  // WHY: the app never uses next/image, and /_next/image is a public, unauthenticated endpoint (the proxy
  // matcher skips it) that carried unauthenticated RCE advisories up to 16.4.0. With this set the server
  // answers 404 there (next-server.js: `imagesConfig.unoptimized` -> render404), so nothing is decoded.
  images: { unoptimized: true },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Content-Security-Policy", value: csp },
          // WHY: deny everything unused; geolocation narrowed to (self) — the admin gate form's
          // "use current location" picker, same-origin only, browser still asks the user first.
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), payment=(), usb=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
