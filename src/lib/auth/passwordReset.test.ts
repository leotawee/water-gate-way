import { describe, it, expect, vi, beforeEach } from "vitest";

// ADR-002: the reset flow's guarantees are the transaction in passwordReset.ts
// (single-use + expiry at consume time, wipe in the same transaction) and the
// no-enumeration contract in the forgot action.

type U = { id: string; email: string; role: string; disabled: boolean };
type Reset = { id: string; user_id: string; token_hash: Buffer; expires_at: Date; used_at: Date | null };
type Sess = { user_id: string; token_hash: Buffer };
const h = vi.hoisted(() => ({
  users: [] as U[],
  resets: [] as Reset[],
  sessions: [] as Sess[],
  sent: [] as unknown[],
  executed: [] as string[],
}));

vi.mock("@/lib/db", () => ({
  db: {
    connect: vi.fn(async () => ({
      query: vi.fn(async (sql: string, params?: unknown[]) => {
        const q = sql.trim().replace(/\s+/g, " ");
        h.executed.push(q);
        if (q === "begin" || q === "commit" || q === "rollback") return { rows: [] };
        if (q.startsWith("update password_resets set used_at = now() where token_hash")) {
          const [tokenHash] = params!;
          const pr = h.resets.find(
            (r) => r.token_hash.equals(tokenHash as Buffer) && r.expires_at > new Date() && !r.used_at,
          );
          if (!pr) return { rows: [] };
          pr.used_at = new Date();
          return { rows: [{ user_id: pr.user_id }] };
        }
        if (q.startsWith("update users set password_hash")) {
          const u = h.users.find((x) => x.id === params![1] && !x.disabled);
          return { rows: u ? [{ id: u.id }] : [] };
        }
        if (q.startsWith("update password_resets set used_at = now() where user_id")) {
          const uid = params![0];
          for (const r of h.resets) if (r.user_id === uid) r.used_at = new Date();
          return { rows: [] };
        }
        if (q.startsWith("delete from sessions")) {
          const uid = params![0];
          h.sessions = h.sessions.filter((s) => s.user_id !== uid);
          return { rows: [] };
        }
        if (q.startsWith("delete from remember_tokens")) return { rows: [] };
        throw new Error("unexpected sql: " + q);
      }),
      release: vi.fn(),
    })),
    query: vi.fn(async (sql: string, params?: unknown[]) => {
      if (sql.startsWith("select id from users")) {
        const u = h.users.find((x) => x.email === params![0] && !x.disabled);
        return { rows: u ? [{ id: u.id }] : [] };
      }
      if (sql.startsWith("insert into password_resets")) {
        const [userId, tokenHash, expiresAt] = params! as [string, Buffer, Date];
        h.resets.push({ id: crypto.randomUUID(), user_id: userId, token_hash: tokenHash, expires_at: expiresAt, used_at: null });
        return { rows: [] };
      }
      if (sql.startsWith("insert into action_audit")) return { rows: [] };
      throw new Error("unexpected sql: " + sql);
    }),
  },
}));

vi.mock("@/lib/mail", () => ({ sendMail: vi.fn(async (input: unknown) => { h.sent.push(input); return true; }), appPublicUrl: vi.fn(() => "https://x.test") }));

vi.mock("next/server", () => ({ after: vi.fn((cb: () => unknown) => cb()) }));
vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers({ "x-forwarded-for": "10.0.0.9, 1.1.1.1" })),
  cookies: vi.fn(async () => ({ has: () => false, get: () => undefined, set: () => {}, delete: () => {} })),
}));

import { createResetToken, consumeResetToken } from "@/lib/auth/passwordReset";
import { requestReset } from "@/app/forgot-password/actions";
import { resetPassword } from "@/app/reset-password/actions";
import { hashPassword } from "@/lib/auth/password";

const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of f2entries(o)) f.set(k, v);
  return f;
};
const f2entries = (o: Record<string, string>): [string, string][] => Object.entries(o);

beforeEach(() => {
  h.users = [{ id: "u-1", email: "officer@x.co", role: "operator", disabled: false }];
  h.resets = [];
  h.sessions = [{ user_id: "u-1", token_hash: Buffer.from("x") }];
  h.sent = [];
  h.executed = [];
});

describe("forgot request", () => {
  it("creates a token + sends mail for an existing account", async () => {
    await expect(requestReset(undefined, form({ email: "officer@x.co" }))).rejects.toThrow("NEXT_REDIRECT");
    expect(h.sent.length).toBe(1);
    const text = (h.sent[0] as { text: string }).text;
    expect(text).toContain("https://x.test/reset-password?token=");
  });
  it("answers identically for an unknown email (no mail, same redirect)", async () => {
    await expect(requestReset(undefined, form({ email: "nobody@x.co" }))).rejects.toThrow("NEXT_REDIRECT");
    expect(h.sent.length).toBe(0);
  });
  it("never sends to disabled accounts", async () => {
    h.users[0].disabled = true;
    await expect(requestReset(undefined, form({ email: "officer@x.co" }))).rejects.toThrow("NEXT_REDIRECT");
    expect(h.sent.length).toBe(0);
  });
});

describe("reset consume", () => {
  it("valid token sets the password and wipes sessions; reuse is refused", async () => {
    const token = await createResetToken("u-1");
    const out = await consumeResetToken(token, "NEWHASH");
    expect(out).toEqual({ userId: "u-1" });
    expect(h.sessions.length).toBe(0);
    expect(await consumeResetToken(token, "NEWER")).toBeNull();
  });
  it("refuses a disabled account's token (rollback, no commit)", async () => {
    h.users[0].disabled = true;
    const token = await createResetToken("u-1");
    expect(await consumeResetToken(token, "H")).toBeNull();
    expect(h.executed).not.toContain("commit");
    expect(h.executed).toContain("rollback");
  });
  it("kills the user's other outstanding links on a successful reset", async () => {
    await createResetToken("u-1");
    const token = await createResetToken("u-1");
    expect(await consumeResetToken(token, "H")).toEqual({ userId: "u-1" });
    expect(h.resets.every((r) => r.used_at)).toBe(true);
  });
  it("refuses unknown and expired tokens", async () => {
    expect(await consumeResetToken("garbage", "H")).toBeNull();
    const token = await createResetToken("u-1");
    h.resets[0].expires_at = new Date(Date.now() - 1000);
    expect(await consumeResetToken(token, "H")).toBeNull();
  });
});

describe("resetPassword action", () => {
  it("mismatched confirm is rejected without consuming the token", async () => {
    const token = await createResetToken("u-1");
    const out = await resetPassword(undefined, form({ token, password: "long-enough-1", confirm: "different-1" }));
    expect(out).toEqual({ error: "mismatch" });
    // token still usable afterwards
    expect(await consumeResetToken(token, await hashPassword("long-enough-1"))).toEqual({ userId: "u-1" });
  });
  it("success redirects to /login?reset=1", async () => {
    const token = await createResetToken("u-1");
    await expect(resetPassword(undefined, form({ token, password: "long-enough-1", confirm: "long-enough-1" }))).rejects.toThrow("NEXT_REDIRECT");
  });
  it("short password gets its own error, not invalid, and the token survives", async () => {
    const token = await createResetToken("u-1");
    const out = await resetPassword(undefined, form({ token, password: "short1", confirm: "short1" }));
    expect(out).toEqual({ error: "password" });
    expect(await consumeResetToken(token, await hashPassword("long-enough-1"))).toEqual({ userId: "u-1" });
  });
  it("bad token gives one generic invalid", async () => {
    expect(await resetPassword(undefined, form({ token: "nope", password: "long-enough-1", confirm: "long-enough-1" }))).toEqual({ error: "invalid" });
  });
});
