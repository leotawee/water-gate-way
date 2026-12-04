import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: { query: vi.fn() } }));
vi.mock("@/lib/auth/password", () => ({ hashPassword: vi.fn() }));
vi.mock("@/lib/auth/rateLimit", () => ({
  registerByIp: { hit: vi.fn(() => ({ ok: true })) },
  registerGlobal: { hit: vi.fn(() => ({ ok: true })) },
}));

import { db } from "@/lib/db";
import { register } from "./actions";

const filled = () => {
  const f = new FormData();
  f.set("email", "someone@example.com");
  f.set("password", "long-enough-1");
  f.set("confirm", "long-enough-1");
  return f;
};

// ADR-001: self sign-up is closed. The action refuses before any DB write, so a crafted POST
// cannot create an account even though the route is gone from the nav.
describe("register (closed)", () => {
  it("refuses a well-formed submission without touching the DB", async () => {
    await expect(register(undefined, filled())).resolves.toEqual({ error: "closed" });
    expect(db.query).not.toHaveBeenCalled();
  });

  it("refuses a malformed submission with the same error (no oracle)", async () => {
    const f = new FormData();
    f.set("email", "not-an-email");
    await expect(register(undefined, f)).resolves.toEqual({ error: "closed" });
    expect(db.query).not.toHaveBeenCalled();
  });
});
