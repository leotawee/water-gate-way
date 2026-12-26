export const CHART_TIME_ZONE = "Asia/Bangkok";

/** WHY: samples are stored every 5 minutes by default, but the interval is configurable,
 *  so one hour leaves room for a slower cadence before a reading is called old. */
export const OLD_SAMPLE_MS = 60 * 60 * 1000;

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

// WHY formatToParts: the default th-TH string can carry extra words and the Buddhist year;
// assembling from parts keeps the label to "17 ธ.ค. 18:38" exactly.
const TIME_OF_DAY = new Intl.DateTimeFormat("en-GB", {
  timeZone: CHART_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const DATE_TIME = new Intl.DateTimeFormat("th-TH", {
  timeZone: CHART_TIME_ZONE,
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
/** en-CA renders YYYY-MM-DD, so the string is the Bangkok calendar date to compare. */
const CALENDAR_DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: CHART_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function partsOf(fmt: Intl.DateTimeFormat, ms: number): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of fmt.formatToParts(ms)) out[part.type] = part.value;
  return out;
}

/** Axis tick: HH:MM, with the Thai day and month in front when the chart spans more than one day. */
export function formatTick(iso: string, withDate: boolean): string {
  if (withDate) return formatFull(iso);
  const p = partsOf(TIME_OF_DAY, Date.parse(iso));
  return `${p.hour}:${p.minute}`;
}

/** Always date and time, e.g. "17 ธ.ค. 18:38" (Bangkok, 24-hour clock, no year). */
export function formatFull(iso: string): string {
  const p = partsOf(DATE_TIME, Date.parse(iso));
  return `${p.day} ${p.month} ${p.hour}:${p.minute}`;
}

/** True when any sample falls on a different Bangkok calendar date than today. */
export function spansOtherDay(isos: readonly string[], nowMs: number): boolean {
  const today = CALENDAR_DAY.format(nowMs);
  return isos.some((iso) => CALENDAR_DAY.format(Date.parse(iso)) !== today);
}

/** Relative age in Thai. A timestamp ahead of the clock counts as just now (clock skew, not a future reading). */
export function ageLabel(iso: string, nowMs: number): string {
  const diff = nowMs - Date.parse(iso);
  if (diff < MINUTE_MS) return "เมื่อสักครู่";
  if (diff < HOUR_MS) return `${Math.floor(diff / MINUTE_MS)} นาทีที่แล้ว`;
  if (diff < DAY_MS) return `${Math.floor(diff / HOUR_MS)} ชั่วโมงที่แล้ว`;
  return `${Math.floor(diff / DAY_MS)} วันที่แล้ว`;
}

/** Older than OLD_SAMPLE_MS. A future timestamp is never old. */
export function isOldSample(iso: string, nowMs: number): boolean {
  return nowMs - Date.parse(iso) > OLD_SAMPLE_MS;
}
