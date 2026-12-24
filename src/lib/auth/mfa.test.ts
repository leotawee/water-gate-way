import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ query: vi.fn(), sendMail: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: { query: h.query } }));
vi.mock("@/lib/mail", () => ({ sendMail: h.sendMail, appPublicUrl: () => "https://app.test" }));

import { consumeMfaCode, sendMfaCode } from "./mfa";

const user = { id: "u-send", email: "op@x.co" };

beforeEach(() => {
  h.query.mockReset().mockResolvedValue({ rowCount: 1 });
  h.sendMail.mockReset().mockResolvedValue(true);
});

describe("emailed sign-in code", () => {
  it("mails six digits and stores only a keyed hash of them", async () => {
    expect(await sendMfaCode("tok", user)).toBe("sent");
    const code = /คือ (\d{6})/.exec(h.sendMail.mock.calls[0][0].text)![1];
    expect(h.sendMail.mock.calls[0][0].html).toContain(`>${code}</td>`);
    expect(h.sendMail.mock.calls[0][0].headers).toEqual({ "OTP-Token": `"${code}"; origin="https://app.test"` });
    expect(h.sendMail.mock.calls[0][0].subject).not.toContain(code);
    expect(JSON.stringify(h.query.mock.calls)).not.toContain(code);
  });

  it("sends nothing while a code is still alive", async () => {
    h.query.mockResolvedValueOnce({ rowCount: 0 });
    expect(await sendMfaCode("tok", user)).toBe("pending");
    expect(h.sendMail).not.toHaveBeenCalled();
  });

  it("releases the code when the mail fails, so it can be sent again", async () => {
    h.sendMail.mockRejectedValueOnce(new Error("down"));
    expect(await sendMfaCode("tok", user)).toBe("failed");
    expect(h.query.mock.calls.at(-1)![0]).toContain("otp_hash = null");
  });

  it("stops mailing one account after five sends", async () => {
    const results = [];
    for (let i = 0; i < 6; i++) results.push(await sendMfaCode("tok", { id: "u-flood", email: "a@x.co" }, true));
    expect(results.at(-1)).toBe("rate_limited");
    expect(h.sendMail).toHaveBeenCalledTimes(5);
  });

  it("does not compare the code once the attempts are used up", async () => {
    h.query.mockResolvedValueOnce({ rowCount: 0 });
    expect(await consumeMfaCode("tok", "123456")).toBe(false);
    expect(h.query).toHaveBeenCalledTimes(1);
  });
});
