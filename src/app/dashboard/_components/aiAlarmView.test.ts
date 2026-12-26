import { describe, expect, it } from "vitest";
import { aiAlarmView, type AiAlarmInput } from "./aiAlarmView";

const base: AiAlarmInput = { personCount: 0, alarm: null, stale: false, windowOk: true, silenced: false };
const view = (o: Partial<AiAlarmInput>) => aiAlarmView({ ...base, ...o });

describe("aiAlarmView", () => {
  it("stale feed with people counted is unknown, never a person-seen claim", () => {
    expect(view({ stale: true, personCount: 3, alarm: true })).toEqual({
      tone: "unknown",
      label: "ไม่ทราบสถานะ",
      detail: "ไม่มีข้อมูลล่าสุดจากกล้อง ระบบจะไม่สั่งไซเรนเอง",
    });
  });

  it("null person count with the siren reported on is unknown", () => {
    expect(view({ personCount: null, alarm: true })).toEqual({
      tone: "unknown",
      label: "ไม่ทราบสถานะ",
      detail: "ไม่มีข้อมูลล่าสุดจากกล้อง ระบบจะไม่สั่งไซเรนเอง",
    });
  });

  it("person seen in the window with the siren reported on is danger", () => {
    expect(view({ personCount: 2, alarm: true })).toEqual({
      tone: "danger",
      label: "พบคน ไซเรนเปิดอยู่",
      detail: "ตรวจพบ 2 คนจากกล้อง อุปกรณ์รายงานว่าไซเรนเปิดอยู่",
    });
  });

  it("person seen in the window with the siren not reported on is warn", () => {
    expect(view({ personCount: 1, alarm: false })).toEqual({
      tone: "warn",
      label: "พบคน ไซเรนยังไม่เปิด",
      detail: "ตรวจพบ 1 คนจากกล้อง อุปกรณ์ยังไม่ยืนยันว่าไซเรนเปิด",
    });
  });

  it("person seen with an unknown siren state is warn, not danger", () => {
    expect(view({ personCount: 1, alarm: null }).tone).toBe("warn");
  });

  it("silenced while a person is still seen is warn and says the silence holds until nobody is seen", () => {
    expect(view({ personCount: 1, alarm: true, silenced: true })).toEqual({
      tone: "warn",
      label: "ปิดชั่วคราว (บำรุงรักษา)",
      detail: "ยังเห็นคนจากกล้อง ไซเรนยังถูกปิดด้วยมือจนกว่าจะไม่พบคน",
    });
  });

  it("silenced with nobody seen does not claim a person is still seen", () => {
    expect(view({ personCount: 0, silenced: true })).toEqual({
      tone: "off",
      label: "เฝ้าระวัง ไม่พบคน",
      detail: "ไม่พบคนจากกล้อง",
    });
  });

  it("person seen outside the window is warn and says the window", () => {
    expect(view({ personCount: 4, windowOk: false, alarm: true })).toEqual({
      tone: "warn",
      label: "พบคน นอกช่วงเฝ้าระวัง",
      detail: "ระบบจะไม่เปิดไซเรนนอกช่วง 21:00–06:00",
    });
  });

  it("nobody seen inside the window is off and says so", () => {
    expect(view({ personCount: 0, windowOk: true })).toEqual({
      tone: "off",
      label: "เฝ้าระวัง ไม่พบคน",
      detail: "ไม่พบคนจากกล้อง",
    });
  });

  it("nobody seen outside the window falls back to the standing watch label", () => {
    expect(view({ personCount: 0, windowOk: false })).toEqual({
      tone: "off",
      label: "พร้อมเฝ้าระวัง 21:00–06:00",
      detail: "ระบบจะเปิดไซเรนเมื่อตรวจพบคนในช่วง 21:00–06:00",
    });
  });
});
