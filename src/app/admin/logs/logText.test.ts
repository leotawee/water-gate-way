import { describe, expect, it } from "vitest";
import { dayParam, describeLog } from "./logText";

describe("describeLog", () => {
  it("names the device, the gate and the outcome of a command", () => {
    expect(describeLog({ source: "control", code: "R0", extra: "failed", subject: "ประตู A" })).toEqual({
      title: "สั่งปิดปั๊ม 2",
      note: "ประตู A · ส่งไม่ถึงอุปกรณ์",
    });
    expect(describeLog({ source: "control", code: "MANUAL", extra: "sent", subject: "gate-1" }).title).toBe(
      "สลับเป็นโหมด ควบคุมเอง",
    );
  });

  it("quotes a rejected command it does not know, including object property names", () => {
    expect(describeLog({ source: "control", code: "constructor", extra: "rejected", subject: "" })).toEqual({
      title: 'คำสั่งที่ไม่รู้จัก "constructor"',
      note: "ไม่รับคำสั่ง",
    });
  });

  it("translates account and admin actions with their detail", () => {
    expect(describeLog({ source: "admin", code: "user.role:operator", extra: "", subject: "a@b.c" })).toEqual({
      title: "เปลี่ยนบทบาทเป็นผู้ควบคุม",
      note: "a@b.c",
    });
    expect(describeLog({ source: "account", code: "login.fail", extra: "disabled", subject: "" })).toEqual({
      title: "เข้าสู่ระบบไม่สำเร็จ",
      note: "บัญชีถูกปิดใช้งาน",
    });
  });

  it("shows an unknown action and detail as stored", () => {
    expect(describeLog({ source: "account", code: "new.action", extra: "x=1", subject: "" })).toEqual({
      title: "new.action",
      note: "x=1",
    });
  });
});

describe("dayParam", () => {
  it("accepts a real day and turns anything else into no filter", () => {
    expect(dayParam("2028-02-29")).toBe("2028-02-29");
    for (const bad of ["2026-02-31", "2026-13-01", "0002-01-01", "2026-1-1", "", "x' or 1=1"]) expect(dayParam(bad)).toBe("");
  });
});
