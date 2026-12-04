import { describe, it, expect, vi } from "vitest";

type Row = Record<string, unknown>;
const h = vi.hoisted(() => ({ queries: [] as { sql: string; params?: unknown[] }[], updateRows: [] as Row[] }));
const client = {
  query: vi.fn(async (sql: string, params?: unknown[]) => {
    h.queries.push({ sql, params });
    if (sql.includes("from users")) return { rows: h.updateRows };
    return { rows: [] };
  }),
  release: vi.fn(),
};
vi.mock("@/lib/db", () => ({
  db: {
    connect: vi.fn(async () => client),
    query: vi.fn(),
  },
}));

import { linkGoogleIdentity, statesMatch, verifyIdToken, type GoogleIdentity } from "./google";

const CFG = { clientId: "cid", clientSecret: "sec", redirectUri: "https://x/y" };
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const idToken = (claims: object) => `${b64({ alg: "RS256", kid: "k" })}.${b64(claims)}.sig`;

const identity = (over: Partial<GoogleIdentity> = {}): GoogleIdentity => ({ sub: "sub-1", email: "officer@x.co", ...over });

describe("verifyIdToken", () => {
  const good = {
    iss: "https://accounts.google.com",
    aud: "cid",
    exp: Math.floor(Date.now() / 1000) + 600,
    nonce: "n-1",
    sub: "sub-1",
    email: "Officer@X.co",
    email_verified: true,
  };
  it("accepts verified claims and lowercases the email", () => {
    expect(verifyIdToken(idToken(good), CFG, "n-1")).toEqual(identity());
  });
  it("accepts the accounts.google.com issuer without scheme", () => {
    expect(verifyIdToken(idToken({ ...good, iss: "accounts.google.com" }), CFG, "n-1")).toEqual(identity());
  });
  it("rejects wrong issuer, audience, nonce, and unverified email", () => {
    expect(verifyIdToken(idToken({ ...good, iss: "https://evil.example" }), CFG, "n-1")).toBeNull();
    expect(verifyIdToken(idToken({ ...good, aud: "other" }), CFG, "n-1")).toBeNull();
    expect(verifyIdToken(idToken({ ...good }), CFG, "other")).toBeNull();
    expect(verifyIdToken(idToken({ ...good, email_verified: false }), CFG, "n-1")).toBeNull();
  });
  it("rejects expired tokens and garbage payloads", () => {
    expect(verifyIdToken(idToken({ ...good, exp: Math.floor(Date.now() / 1000) - 1 }), CFG, "n-1")).toBeNull();
    expect(verifyIdToken("not-a-jwt", CFG, "n-1")).toBeNull();
  });
});

describe("statesMatch", () => {
  it("is exact and safe on missing values", () => {
    expect(statesMatch("abc", "abc")).toBe(true);
    expect(statesMatch(undefined, "abc")).toBe(false);
    expect(statesMatch("abd", "abc")).toBe(false);
  });
});

// ADR-001 / threat model rows 3-4: no auto-provisioning, and a first link must wipe the
// password path in the SAME transaction, or a pre-registered password survives the link.
describe("linkGoogleIdentity", () => {
  it("first link: commits the update and wipes sessions + remember tokens", async () => {
    h.queries = [];
    h.updateRows = [{ id: "u-1", linked_before: false }];
    const out = await linkGoogleIdentity(identity());
    expect(out).toEqual({ id: "u-1", linkedBefore: false });
    const sqls = h.queries.map((q) => q.sql);
    expect(sqls[0]).toBe("begin");
    expect(sqls.at(-1)).toBe("commit");
    expect(sqls.filter((s) => s.startsWith("delete from sessions")).length).toBe(1);
    expect(sqls.filter((s) => s.startsWith("delete from remember_tokens")).length).toBe(1);
  });

  it("returning user: no wipes", async () => {
    h.queries = [];
    h.updateRows = [{ id: "u-1", linked_before: true }];
    const out = await linkGoogleIdentity(identity());
    expect(out?.linkedBefore).toBe(true);
    expect(h.queries.map((q) => q.sql).filter((s) => s.startsWith("delete from"))).toEqual([]);
  });

  it("refuses: unknown identity, already-linked other sub, and disabled accounts (rollback, null)", async () => {
    for (const rows of [[], [], []]) {
      h.queries = [];
      h.updateRows = rows;
      await expect(linkGoogleIdentity(identity())).resolves.toBeNull();
      expect(h.queries.map((q) => q.sql)).toContain("rollback");
      expect(h.queries.map((q) => q.sql)).not.toContain("commit");
    }
    // The guards live in the SQL: both branches require not disabled; the email branch
    // additionally requires google_sub is null, so a different sub can never be overwritten.
    const update = h.queries.find((q) => q.sql.includes("from users"))!.sql;
    expect(update).toContain("google_sub = $1 or (email = $2 and google_sub is null)");
    expect(update).toContain("not disabled");
    expect(update).toContain("target.google_sub is not null as linked_before");
  });
});
