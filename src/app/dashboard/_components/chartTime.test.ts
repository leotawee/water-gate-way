import { describe, expect, it } from "vitest";
import { OLD_SAMPLE_MS, ageLabel, formatFull, formatTick, isOldSample, spansOtherDay } from "./chartTime";

// 2026-12-17 12:00 Bangkok is 05:00 UTC on the 17th.
const NOW = Date.parse("2026-12-17T05:00:00Z");

describe("formatFull", () => {
  it("shows the Thai day, short month and 24-hour time in Bangkok", () => {
    expect(formatFull("2026-12-17T11:38:00Z")).toBe("17 ธ.ค. 18:38");
  });
  it("writes midnight as 00:xx, never 24:xx", () => {
    expect(formatFull("2026-12-16T17:05:00Z")).toBe("17 ธ.ค. 00:05");
  });
});

describe("formatTick", () => {
  it("shows only HH:MM when the chart is on one day", () => {
    expect(formatTick("2026-12-17T11:38:00Z", false)).toBe("18:38");
  });
  it("adds the date when the chart spans other days", () => {
    expect(formatTick("2026-12-17T11:38:00Z", true)).toBe("17 ธ.ค. 18:38");
  });
});

describe("spansOtherDay", () => {
  it("is false when every sample is on today's Bangkok date", () => {
    expect(spansOtherDay(["2026-12-17T01:00:00Z", "2026-12-17T04:59:00Z"], NOW)).toBe(false);
  });
  it("uses the Bangkok date, so a sample just after Bangkok midnight is today even though its UTC date is yesterday", () => {
    // 2026-12-16 17:30 UTC is 2026-12-17 00:30 Bangkok.
    const nowBangkokEarly = Date.parse("2026-12-17T01:00:00Z");
    expect(spansOtherDay(["2026-12-16T17:30:00Z"], nowBangkokEarly)).toBe(false);
  });
  it("is true when one sample is on a different Bangkok date", () => {
    expect(spansOtherDay(["2026-12-17T04:00:00Z", "2026-12-16T10:00:00Z"], NOW)).toBe(true);
  });
  it("treats a sample from before Bangkok midnight as another day", () => {
    // 2026-12-16 16:50 UTC is 2026-12-16 23:50 Bangkok.
    const nowBangkokEarly = Date.parse("2026-12-17T01:00:00Z");
    expect(spansOtherDay(["2026-12-16T16:50:00Z"], nowBangkokEarly)).toBe(true);
  });
});

describe("ageLabel", () => {
  it("says just now under one minute", () => {
    expect(ageLabel(new Date(NOW - 30_000).toISOString(), NOW)).toBe("เมื่อสักครู่");
  });
  it("counts minutes from one minute up to an hour", () => {
    expect(ageLabel(new Date(NOW - 60_000).toISOString(), NOW)).toBe("1 นาทีที่แล้ว");
    expect(ageLabel(new Date(NOW - 59 * 60_000).toISOString(), NOW)).toBe("59 นาทีที่แล้ว");
  });
  it("counts hours from one hour up to a day", () => {
    expect(ageLabel(new Date(NOW - 3 * 60 * 60_000).toISOString(), NOW)).toBe("3 ชั่วโมงที่แล้ว");
    expect(ageLabel(new Date(NOW - 23 * 60 * 60_000).toISOString(), NOW)).toBe("23 ชั่วโมงที่แล้ว");
  });
  it("counts days from one day on", () => {
    expect(ageLabel(new Date(NOW - 2 * 24 * 60 * 60_000).toISOString(), NOW)).toBe("2 วันที่แล้ว");
    expect(ageLabel(new Date(NOW - 9 * 24 * 60 * 60_000).toISOString(), NOW)).toBe("9 วันที่แล้ว");
  });
  it("treats a future timestamp as just now", () => {
    expect(ageLabel(new Date(NOW + 10 * 60_000).toISOString(), NOW)).toBe("เมื่อสักครู่");
  });
});

describe("isOldSample", () => {
  it("is not old at exactly the one-hour limit", () => {
    expect(OLD_SAMPLE_MS).toBe(60 * 60 * 1000);
    expect(isOldSample(new Date(NOW - OLD_SAMPLE_MS).toISOString(), NOW)).toBe(false);
  });
  it("is old just past the one-hour limit", () => {
    expect(isOldSample(new Date(NOW - OLD_SAMPLE_MS - 1).toISOString(), NOW)).toBe(true);
  });
  it("is not old for a fresh sample", () => {
    expect(isOldSample(new Date(NOW - 5 * 60_000).toISOString(), NOW)).toBe(false);
  });
  it("is never old for a future timestamp", () => {
    expect(isOldSample(new Date(NOW + 60 * 60_000).toISOString(), NOW)).toBe(false);
  });
});
