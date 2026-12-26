import type { PillTone } from "@/components/StatePill";

export type AiAlarmInput = {
  /** Person count from the camera; null = no reading. */
  personCount: number | null;
  /** The siren's reported state (devices.alarm). null = not reported. */
  alarm: boolean | null;
  /** Telemetry feed stale: nothing on this row is trusted. */
  stale: boolean;
  /** Inside the night window (or the demo override). */
  windowOk: boolean;
  /** Silenced by a human for this episode (maintenance latch). */
  silenced: boolean;
};

export type AiAlarmView = { tone: PillTone; label: string; detail: string };

/** What the AI Alarm row says. Order matters: each branch assumes the ones above it did not match.
 *  WHY stale/null first: the row must never look live or confirmed from a feed it cannot trust. */
export function aiAlarmView({ personCount, alarm, stale, windowOk, silenced }: AiAlarmInput): AiAlarmView {
  if (stale || personCount === null) {
    return { tone: "unknown", label: "ไม่ทราบสถานะ", detail: "ไม่มีข้อมูลล่าสุดจากกล้อง ระบบจะไม่สั่งไซเรนเอง" };
  }
  const seen = personCount > 0;
  if (seen && windowOk && !silenced) {
    // WHY alarm === true: the siren is only claimed open once the device itself reports it.
    if (alarm === true) {
      return {
        tone: "danger",
        label: "พบคน ไซเรนเปิดอยู่",
        detail: `ตรวจพบ ${personCount} คนจากกล้อง อุปกรณ์รายงานว่าไซเรนเปิดอยู่`,
      };
    }
    return {
      tone: "warn",
      label: "พบคน ไซเรนยังไม่เปิด",
      detail: `ตรวจพบ ${personCount} คนจากกล้อง อุปกรณ์ยังไม่ยืนยันว่าไซเรนเปิด`,
    };
  }
  // WHY seen: the silence only means something while a person is still on camera; with nobody seen it lifts.
  if (silenced && seen) {
    return {
      tone: "warn",
      label: "ปิดชั่วคราว (บำรุงรักษา)",
      detail: "ยังเห็นคนจากกล้อง ไซเรนยังถูกปิดด้วยมือจนกว่าจะไม่พบคน",
    };
  }
  if (seen) {
    return { tone: "warn", label: "พบคน นอกช่วงเฝ้าระวัง", detail: "ระบบจะไม่เปิดไซเรนนอกช่วง 00:00–06:00" };
  }
  if (windowOk) {
    return { tone: "off", label: "เฝ้าระวัง ไม่พบคน", detail: "ไม่พบคนจากกล้อง" };
  }
  return {
    tone: "off",
    label: "พร้อมเฝ้าระวัง 00:00–06:00",
    detail: "ระบบจะเปิดไซเรนเมื่อตรวจพบคนในช่วง 00:00–06:00",
  };
}
