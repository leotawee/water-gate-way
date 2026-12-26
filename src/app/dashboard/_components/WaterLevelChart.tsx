"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ReferenceArea,
  ReferenceDot,
  ResponsiveContainer,
  type TooltipValueType,
} from "recharts";
import { ChartIcon } from "@solar-icons/react/linear/chart";
import { FileDownloadIcon } from "@solar-icons/react/linear/file-download";
import { Button } from "@/components/ui/button";
import CardTitle from "@/components/CardTitle";
import { useRedirectToLogin } from "@/hooks/useRedirectToLogin";
import { LEVEL_DANGER_M, LEVEL_MAX_M, LEVEL_WARN_M } from "./levels";
import { ageLabel, formatFull, formatTick, isOldSample, spansOtherDay } from "./chartTime";

// WHY: Recharts takes SVG attributes, which cannot read CSS variables; these mirror the @theme tokens in globals.css.
const CHART = {
  accent: "#3860b0",
  grid: "#eef0ec",
  axis: "#c9cec6",
  tick: "#55606a",
  warn: "#a35207",
  danger: "#b4231b",
  fg: "#142029",
  border: "#e1e4df",
  /** Ring around the active dot: the panel surface, so it reads as a cut-out. */
  bgRing: "#ffffff",
} as const;

interface DataPoint {
  measuredAt: string;
  level: number;
}

interface ApiWaterLevel {
  id: number;
  device_id: string;
  water_height: number;
  measured_at: string;
}

const POLL_MS = 5 * 60 * 1000;

function mapApiToChart(rows: ApiWaterLevel[]): DataPoint[] {
  return rows.map((row) => ({
    measuredAt: row.measured_at,
    level: Number(row.water_height),
  }));
}

const formatTooltip = (value: TooltipValueType | undefined): [string, string] => {
  const raw = Array.isArray(value) ? value[0] : value;
  const num = typeof raw === "number" ? raw : Number(raw ?? 0);
  return [`${num.toFixed(2)} ม.`, "ระดับน้ำ"];
};

/* Threshold boundary lines in Thai words, so colour never carries the meaning alone.
   The zones behind them (ReferenceArea below) are tinted at ~5% — visible as regions,
   quiet enough that the blue water body stays the loudest thing on the plot. */
const REFS = [
  // WHY cls: the legend is plain HTML, so it uses theme tokens; color (hex) exists only for
  // the SVG stroke, which cannot read CSS variables.
  { y: LEVEL_WARN_M, color: CHART.warn, cls: "text-warn border-warn", label: `ระดับเตือน ${LEVEL_WARN_M} ม.` },
  { y: LEVEL_DANGER_M, color: CHART.danger, cls: "text-danger border-danger", label: `ระดับอันตราย ${LEVEL_DANGER_M} ม.` },
];

/** History of the stored water levels (the last 24 rows), with the CSV export of the same table. */
export default function WaterLevelChart({ gateId }: { gateId: string }) {
  const [data, setData] = useState<DataPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // WHY: set with the rows, so the age label and the stale check share one clock reading.
  const [nowMs, setNowMs] = useState(0);
  const redirectToLogin = useRedirectToLogin();

  const fetchWaterLevels = useCallback(async () => {
    try {
      const res = await fetch(`/api/water-level?gate=${encodeURIComponent(gateId)}`, { cache: "no-store" });
      if (res.status === 401) {
        redirectToLogin();
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rows: unknown = await res.json();
      if (!Array.isArray(rows)) throw new Error("Response is not an array");
      setData(mapApiToChart(rows as ApiWaterLevel[]));
      setNowMs(Date.now());
      setError(null);
    } catch (err) {
      // WHY: clear stale points so the chart never shows data we failed to refresh
      console.error("[Dashboard] Failed to fetch water levels:", err);
      setData([]);
      setError("โหลดประวัติระดับน้ำไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, [gateId, redirectToLogin]);

  useEffect(() => {
    // WHY: the first load awaits the network before any setState, so this is not a synchronous update.
    void (async () => {
      await fetchWaterLevels();
    })();
    const id = setInterval(fetchWaterLevels, POLL_MS);
    return () => clearInterval(id);
  }, [fetchWaterLevels]);

  const last = data.length > 0 ? data[data.length - 1] : null;
  const showDate = spansOtherDay(data.map((point) => point.measuredAt), nowMs);
  const lastStale = last !== null && isOldSample(last.measuredAt, nowMs);

  return (
    <div className="flex min-h-0 min-w-0 flex-col">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <CardTitle icon={ChartIcon}>ประวัติ 24 ค่าล่าสุด</CardTitle>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {/* WHY: a legend row instead of in-plot labels — labels anchored to the threshold lines
              collide with the flat data line and the axes whenever levels sit near a boundary. */}
          {REFS.map((r) => (
            <span key={r.y} className={`flex items-center gap-1.5 text-xs font-bold ${r.cls}`}>
              <span aria-hidden="true" className="inline-block h-0 w-5 border-t-2 border-dashed" />
              {r.label}
            </span>
          ))}
        </div>
        <Button variant="outline" size="sm" className="min-h-11" asChild>
          <a id="download-graph-data" href={`/api/water-level/download?gate=${encodeURIComponent(gateId)}`} download={`water_levels_${gateId}.csv`}>
            <FileDownloadIcon className="size-4" aria-hidden="true" />
            ดาวน์โหลด CSV
          </a>
        </Button>
      </div>

      {last && (
        <p className={`mb-2 text-sm ${lastStale ? "font-bold text-warn" : "text-muted"}`}>
          {`${lastStale ? "ข้อมูลเก่า: " : ""}ค่าล่าสุดที่บันทึก ${formatFull(last.measuredAt)} · ${ageLabel(last.measuredAt, nowMs)}`}
        </p>
      )}

      {/* WHY: every state keeps the plot's height, so nothing below jumps when the data lands. */}
      {data.length === 0 ? (
        <div role="status" className="flex h-full min-h-60 w-full flex-1 items-center justify-center rounded-md border border-dashed border-border">
          <span className={`text-sm ${error ? "text-danger" : "text-muted"}`}>
            {loading ? "กำลังโหลดข้อมูล…" : (error ?? "ยังไม่มีข้อมูลระดับน้ำที่บันทึกไว้")}
          </span>
          {error && (
            <button
              type="button"
              onClick={fetchWaterLevels}
              className="ml-3 cursor-pointer text-sm font-bold text-fg underline underline-offset-2 hover:no-underline"
            >
              ลองอีกครั้ง
            </button>
          )}
        </div>
      ) : (
        <div
          // WHY role="img": Recharts renders an unlabelled SVG; the trend is non-text content that
          // needs an accessible name (WCAG 1.1.1). The numbers themselves stay in the gauge + CSV.
          // WHY anim-fade-in: softens the placeholder -> chart handoff (mounts once; the 5-min poll
          // updates in place and never replays it).
          role="img"
          aria-label={`กราฟประวัติระดับน้ำ 24 ค่าล่าสุด พร้อมโซนระดับเตือนเกิน ${LEVEL_WARN_M} เมตร และโซนระดับอันตรายเกิน ${LEVEL_DANGER_M} เมตร${last ? ` ค่าล่าสุดที่บันทึก ${formatFull(last.measuredAt)}` : ""}`}
          className="anim-fade-in h-full min-h-60 w-full flex-1"
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 18, right: 32, left: 0, bottom: 0 }}>
              <defs>
                {/* The water body: the fill under the line is the level's mass, not decoration. */}
                <linearGradient id="water-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={CHART.accent} stopOpacity={0.22} />
                  <stop offset="100%" stopColor={CHART.accent} stopOpacity={0.03} />
                </linearGradient>
              </defs>

              {/* Zones first (behind everything): above danger, above warn — ~5% tints so the
                  operator reads "which region am I in" before reading any number. */}
              <ReferenceArea y1={LEVEL_DANGER_M} y2={LEVEL_MAX_M} fill={CHART.danger} fillOpacity={0.05} stroke="none" />
              <ReferenceArea y1={LEVEL_WARN_M} y2={LEVEL_DANGER_M} fill={CHART.warn} fillOpacity={0.05} stroke="none" />

              <CartesianGrid vertical={false} stroke={CHART.grid} />
              <XAxis
                dataKey="measuredAt"
                tickFormatter={(iso: string) => formatTick(iso, showDate)}
                tick={{ fontSize: 12, fill: CHART.tick }}
                tickLine={false}
                axisLine={{ stroke: CHART.axis }}
                interval="preserveStartEnd"
                minTickGap={showDate ? 64 : 24}
              />
              {/* Fixed width wide enough for "8 ม." ticks, so the unit never clips at 375px. */}
              <YAxis
                domain={[0, LEVEL_MAX_M]}
                ticks={[0, 2, 4, 6, 8]}
                width={44}
                tick={{ fontSize: 12, fill: CHART.tick }}
                tickLine={false}
                axisLine={false}
                unit=" ม."
              />
              {/* WHY: instant tracking — the default 400ms ease transform makes the tooltip trail
                  the pointer; the Area below already opts out for the same reason. */}
              <Tooltip
                isAnimationActive={false}
                formatter={formatTooltip}
                labelFormatter={(label) => formatFull(String(label))}
                cursor={{ stroke: CHART.tick, strokeOpacity: 0.4 }}
                contentStyle={{
                  backgroundColor: "#ffffff",
                  border: `1px solid ${CHART.border}`,
                  borderRadius: 8,
                  padding: "8px 10px",
                  boxShadow: "0 2px 8px rgba(20,32,41,0.08)",
                  color: CHART.fg,
                  fontSize: 12,
                }}
                labelStyle={{ color: CHART.tick, fontWeight: 700 }}
                itemStyle={{ color: CHART.fg, fontWeight: 700 }}
              />
              {REFS.map((r) => (
                <ReferenceLine
                  key={r.y}
                  y={r.y}
                  stroke={r.color}
                  strokeDasharray="4 3"
                />
              ))}
              {/* Straight segments: a smoothed curve would invent levels between readings.
                  Small open dots: each one is a real radar sample, not a synthetic point. */}
              <Area
                type="linear"
                dataKey="level"
                stroke={CHART.accent}
                strokeWidth={2}
                fill="url(#water-fill)"
                dot={{ r: 2, fill: CHART.accent, strokeWidth: 0 }}
                activeDot={{ r: 4, fill: CHART.accent, stroke: CHART.bgRing, strokeWidth: 2 }}
                isAnimationActive={false}
              />
              {/* The newest reading leads: cut-out dot + its value, so PRODUCT job #1 ("know the
                  level within one second") is answered without hunting the tooltip. */}
              {last && (
                <ReferenceDot
                  x={last.measuredAt}
                  y={last.level}
                  r={4.5}
                  fill={CHART.accent}
                  stroke={CHART.bgRing}
                  strokeWidth={2}
                  label={{
                    value: `${last.level.toFixed(2)} ม.`,
                    position: "top",
                    fill: CHART.fg,
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
