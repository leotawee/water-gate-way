import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  user: null as null | { id: string },
  row: null as null | { avatar_webp: Buffer; avatar_updated_at: Date },
}));

vi.mock("@/lib/db", () => ({
  db: { query: vi.fn(async () => ({ rows: h.row ? [h.row] : [] })) },
}));

// Same contract as src/lib/auth/dal.ts without cookies/DB (same shape as the profile actions test).
vi.mock("@/lib/auth/dal", () => ({
  AuthError: class extends Error {},
  requireUser: vi.fn(async () => {
    if (!h.user) throw new Error("unauthenticated");
    return h.user;
  }),
  authErrorResponse: vi.fn(() => new Response("unauthorized", { status: 401 })),
}));

import { GET } from "./route";

const WEBP = Buffer.from("RIFF0000WEBPtestdata");
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const row = (avatar_webp: Buffer) => ({ avatar_webp, avatar_updated_at: new Date("2026-12-22T00:00:00Z") });

describe("GET /api/users/me/avatar", () => {
  beforeEach(() => {
    h.user = { id: "00000000-0000-4000-8000-000000000001" };
  });

  // REGRESSION: a Safari upload is JPEG; served as image/webp the browser cannot decode it.
  it("serves the JPEG that Safari uploaded as image/jpeg", async () => {
    h.row = row(JPEG);
    const res = await GET(new Request("http://localhost/api/users/me/avatar"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array(JPEG));
  });

  it("keeps serving WebP avatars as image/webp", async () => {
    h.row = row(WEBP);
    const res = await GET(new Request("http://localhost/api/users/me/avatar"));
    expect(res.headers.get("content-type")).toBe("image/webp");
  });
});
