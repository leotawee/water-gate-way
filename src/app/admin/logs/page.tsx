import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdminPage } from "@/lib/auth/dal";
import { DocumentTextIcon } from "@solar-icons/react/linear/document-text";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import AdminShell from "../_components/AdminShell";
import FilterForm, { FIELD_LABEL, FilterSelect } from "../_components/FilterForm";
import { firstParam } from "../_components/shared";
import { dayParam, describeLog, type LogEntry } from "./logText";

export const metadata: Metadata = { title: "บันทึกเหตุการณ์" };

const THAI_TIME = new Intl.DateTimeFormat("th-TH", {
  timeZone: "Asia/Bangkok",
  dateStyle: "short",
  timeStyle: "medium",
  hour12: false,
});

const THAI_DAY = new Intl.DateTimeFormat("th-TH", { timeZone: "UTC", dateStyle: "medium" });
const thaiDay = (day: string) => THAI_DAY.format(new Date(day));

type LogRow = LogEntry & { created_at: string; email: string | null; ip: string | null };

/** The three audit feeds: control commands, admin operations, account actions. */
const FEEDS = `select created_at, email, source, code, extra, subject, ip from (
  select ca.created_at, u.email::text as email, 'control' as source,
         ca.command as code, ca.status as extra, coalesce(g.name, ca.gate_id) as subject, host(ca.ip) as ip
  from control_audit ca left join users u on u.id = ca.user_id left join gates g on g.id = ca.gate_id
  union all
  select aa.created_at, u.email::text, case when aa.action = 'user.register' then 'account' else 'admin' end,
         aa.action, '', coalesce(tu.email::text, tg.name, aa.target), host(aa.ip)
  from admin_audit aa left join users u on u.id = aa.actor_id
       left join users tu on aa.target = 'user:' || tu.id::text
       left join gates tg on aa.target = 'gate:' || tg.id
  union all
  select a.created_at, u.email::text, 'account', a.action, a.detail, '', host(a.ip)
  from action_audit a left join users u on u.id = a.user_id
) t`;

const SOURCES: Record<LogEntry["source"], { label: string; style: string }> = {
  control: { label: "คำสั่งอุปกรณ์", style: "bg-tint-blue text-accent" },
  admin: { label: "ฝั่งผู้ดูแล", style: "bg-warn-soft text-warn" },
  account: { label: "บัญชี", style: "bg-surface-2 text-fg" },
};
const KINDS = Object.values(SOURCES).map((s) => s.label);

// A device command without a user is the night watch; anything else is a sign-in nobody matched.
const unnamed = (r: LogRow) => (r.source === "control" ? "ระบบเฝ้าระวังอัตโนมัติ" : "ไม่ทราบผู้ใช้");

const FIELD = "grid min-w-0 gap-1.5";

type Props = { searchParams: Promise<{ [key: string]: string | string[] | undefined }> };

/** Accept only complete 24-hour times ("18:00"); anything else means the filter is off. */
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const timeParam = (raw: string): string => (TIME.test(raw) ? raw : "");

export default async function AdminLogsPage({ searchParams }: Props) {
  await requireAdminPage("/admin/logs");
  const sp = await searchParams;
  const q = firstParam(sp.q).trim().slice(0, 100);
  const kindParam = firstParam(sp.kind);
  const kind = KINDS.includes(kindParam) ? kindParam : "";
  const source = (Object.keys(SOURCES) as LogEntry["source"][]).find((s) => SOURCES[s].label === kind) ?? null;
  const dir = firstParam(sp.dir) === "asc" ? "asc" : "desc";
  const from = timeParam(firstParam(sp.from));
  const to = timeParam(firstParam(sp.to));
  const since = dayParam(firstParam(sp.since));
  const until = dayParam(firstParam(sp.until));
  const filtered = Boolean(q || kind || from || to || since || until);
  // WHY a hint, not an error state: an inverted range (จาก > ถึง) simply matches nothing;
  // saying so in the scope line is the cheapest recovery.
  const inverted = Boolean((from && to && from > to) || (since && until && since > until));

  // WHY bound parameters and a whitelisted direction string: user input never becomes SQL text.
  // The time window compares Bangkok wall-clock time, the same clock the เวลา (ไทย) column shows,
  // so "18:00–19:00" means exactly what the operator reads on the rows. The limit lands after the
  // filter, so "100 ล่าสุด" always means "100 ล่าสุดที่ตรงตัวกรอง".
  const query = `${FEEDS} where ($1::text is null or t.source = $1) and ($2::text is null or t.email ilike '%' || $2 || '%') and ($3::text is null or (t.created_at at time zone 'Asia/Bangkok')::time >= $3::time) and ($4::text is null or (t.created_at at time zone 'Asia/Bangkok')::time <= $4::time) and ($5::date is null or (t.created_at at time zone 'Asia/Bangkok')::date >= $5::date) and ($6::date is null or (t.created_at at time zone 'Asia/Bangkok')::date <= $6::date) order by t.created_at ${dir} limit 100`;
  const { rows } = await db.query(query, [source, q || null, from || null, to || null, since || null, until || null]);
  const logs = rows as LogRow[];

  // Chips keep the other filters so switching kind does not erase a search.
  const hrefFor = (k: string) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (dir === "asc") p.set("dir", dir);
    if (since) p.set("since", since);
    if (until) p.set("until", until);
    if (from) p.set("from", from);
    if (to) p.set("to", to);
    if (k) p.set("kind", k);
    const s = p.toString();
    return s ? `/admin/logs?${s}` : "/admin/logs";
  };

  const scopeLine = inverted
    ? "ช่วงวันหรือเวลากลับด้าน ตั้ง “จาก” ให้มาก่อน “ถึง”"
    : `${logs.length} รายการ${dir === "asc" ? "แรก" : "ล่าสุด"}ที่ตรงตัวกรอง${kind ? ` · ${kind}` : ""}${q ? ` · "${q}"` : ""}${since || until ? ` · ${since ? thaiDay(since) : "เริ่มแรก"}–${until ? thaiDay(until) : "วันนี้"}` : ""}${from || to ? ` · ${from || "00:00"}–${to || "23:59"} น.` : ""}`;

  return (
    <AdminShell icon={DocumentTextIcon} title="บันทึกเหตุการณ์" subtitle={inverted ? scopeLine : filtered ? scopeLine : `100 รายการล่าสุด จากทั้งสามระบบ (คำสั่ง · ฝั่งผู้ดูแล · บัญชี)`}>
      {/* One surface: kind chips and the search/sort controls share the card's toolbar row. */}
      <div className="rounded-lg border border-border bg-surface">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-rule px-5 py-4">
          <nav aria-label="กรองตามประเภท" className="flex flex-wrap items-center gap-2">
            <Badge asChild variant={kind === "" ? "default" : "outline"} className="min-h-11 px-3.5">
              <Link href={hrefFor("")} aria-current={kind === "" ? "true" : undefined}>
                ทั้งหมด
              </Link>
            </Badge>
            {KINDS.map((k) => (
              <Badge
                key={k}
                asChild
                variant={kind === k ? "default" : "outline"}
                className="min-h-11 px-3.5"
              >
                <Link href={hrefFor(k)} aria-current={kind === k ? "true" : undefined}>
                  {k}
                </Link>
              </Badge>
            ))}
          </nav>

          <FilterForm
            ariaLabel="ค้นหาและเรียงบันทึกเหตุการณ์"
            className="grid w-full grid-cols-2 items-end gap-x-4 gap-y-3 sm:flex sm:w-auto sm:flex-wrap"
          >
            {/* WHY hidden kind: a GET form replaces the query string, so the chip selection must travel with the form. */}
            <input type="hidden" name="kind" value={kind} />
            <label className={`${FIELD} col-span-2 sm:w-56`}>
              <span className={FIELD_LABEL}>ค้นหาอีเมล</span>
              <Input name="q" type="search" defaultValue={q} placeholder="อีเมล…" />
            </label>
            <label className={FIELD}>
              <span className={FIELD_LABEL}>จากวันที่</span>
              <Input name="since" type="date" defaultValue={since} />
            </label>
            <label className={FIELD}>
              <span className={FIELD_LABEL}>ถึงวันที่</span>
              <Input name="until" type="date" defaultValue={until} />
            </label>
            <label className={FIELD}>
              <span className={FIELD_LABEL}>จากเวลา (ทุกวัน)</span>
              <Input name="from" type="time" step={60} defaultValue={from} />
            </label>
            <label className={FIELD}>
              <span className={FIELD_LABEL}>ถึงเวลา (ทุกวัน)</span>
              <Input name="to" type="time" step={60} defaultValue={to} />
            </label>
            <div className={`${FIELD} col-span-2`}>
              <span className={FIELD_LABEL}>เรียงตามเวลา</span>
              <FilterSelect
                name="dir"
                value={dir === "asc" ? "asc" : ""}
                ariaLabel="เรียงตามเวลา"
                className="w-full sm:w-40"
                options={[
                  { value: "", label: "ใหม่ → เก่า" },
                  { value: "asc", label: "เก่า → ใหม่" },
                ]}
              />
            </div>
          </FilterForm>
        </div>

        <div className="overflow-x-auto">
        <Table className="min-w-full text-sm">
          <TableHeader className="text-left text-sm text-muted">
            <TableRow className="border-rule hover:bg-transparent">
              <TableHead className="px-3 py-3 sm:px-5 font-normal text-muted">เวลา (ไทย)</TableHead>
              <TableHead className="px-3 py-3 sm:px-5 font-normal text-muted">เหตุการณ์</TableHead>
              <TableHead className="hidden px-3 py-3 sm:table-cell sm:px-5 font-normal text-muted">ผู้ใช้</TableHead>
              <TableHead className="hidden px-3 py-3 md:table-cell md:px-5 font-normal text-muted">ประเภท</TableHead>
              <TableHead className="hidden px-3 py-3 font-normal text-muted lg:table-cell md:px-5">IP</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.map((r, i) => {
              const { title, note } = describeLog(r);
              return (
                <TableRow key={i} className="border-rule">
                  <TableCell className="px-3 py-3 align-top whitespace-normal text-fg tabular-nums sm:px-5 sm:whitespace-nowrap">{THAI_TIME.format(new Date(r.created_at))}</TableCell>
                  <TableCell className="px-3 py-3 align-top wrap-anywhere whitespace-normal sm:px-5">
                    <p className="font-bold text-fg">{title}</p>
                    {note && <p className="text-muted">{note}</p>}
                    {/* Phones have no room for the user column; the name moves under the event. */}
                    <p className="text-muted sm:hidden">โดย {r.email ?? unnamed(r)}</p>
                  </TableCell>
                  <TableCell className="hidden px-3 py-3 align-top text-fg sm:table-cell sm:px-5">{r.email ?? unnamed(r)}</TableCell>
                  <TableCell className="hidden px-3 py-3 align-top md:table-cell md:px-5">
                    <Badge className={SOURCES[r.source].style}>{SOURCES[r.source].label}</Badge>
                  </TableCell>
                  <TableCell className="hidden px-3 py-3 align-top text-muted tabular-nums lg:table-cell md:px-5">{r.ip ?? "—"}</TableCell>
                </TableRow>
              );
            })}
            {logs.length === 0 && (
              <TableRow className="border-rule hover:bg-transparent">
                <TableCell colSpan={5} className="px-5 py-6 text-center text-sm text-muted">
                  {filtered ? (
                    <>
                      ไม่มีรายการที่ตรงกับตัวกรอง{" "}
                      <Link href="/admin/logs" className="font-bold text-accent underline underline-offset-2">
                        ล้างตัวกรองทั้งหมด
                      </Link>
                    </>
                  ) : (
                    "ยังไม่มีรายการ"
                  )}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        </div>
      </div>
    </AdminShell>
  );
}
