import { UserCircleIcon } from "@solar-icons/react/linear/user-circle";
import Link from "next/link";
import { requireAdminPage } from "@/lib/auth/dal";
import { db } from "@/lib/db";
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
import CreateUserDialog from "../_components/CreateUserDialog";
import UserConfigDialog from "../_components/UserConfigDialog";
import FilterForm, { FilterSelect } from "../_components/FilterForm";
import { ROLES, ROLE_THAI, firstParam } from "../_components/shared";

const SORTS: Record<string, string> = {
  created_desc: "ใหม่ → เก่า",
  created_asc: "เก่า → ใหม่",
  email: "อีเมล a–z",
};

const FIELD = "grid min-w-44 flex-1 gap-1.5 sm:max-w-44";

/* Role badges carry the page's colour: admin wears the accent tint (the privileged role), operator
   the warn tint, viewer the neutral one — so the privileged rows are findable at squint distance. */
const ROLE_BADGE: Record<string, string> = {
  admin: "bg-tint-blue text-accent",
  operator: "bg-warn-soft text-warn",
  viewer: "bg-surface-2 text-fg",
};

type UserRow = {
  id: string;
  email: string;
  role: string;
  disabled: boolean;
  created_at: Date;
  display_name: string | null;
  phone: string | null;
  line_id: string | null;
};

type Props = { searchParams: Promise<{ [key: string]: string | string[] | undefined }> };

export default async function AdminUsersPage({ searchParams }: Props) {
  const me = await requireAdminPage("/admin/users");
  const sp = await searchParams;
  const q = firstParam(sp.q).trim().slice(0, 100);
  const roleParam = firstParam(sp.role);
  const role = (ROLES as readonly string[]).includes(roleParam) ? roleParam : "";
  const statusParam = firstParam(sp.status);
  const status = statusParam === "active" || statusParam === "disabled" ? statusParam : "";
  const sortParam = firstParam(sp.sort);
  const sort = sortParam in SORTS ? sortParam : "created_asc";
  const filtered = Boolean(q || role || status);

  // WHY in memory: this is a hand-sized admin list; one query, then filters here read clearer than SQL plumbing.
  // Explicit column list, so password_hash is never selected and can never reach the client.
  const { rows } = await db.query(
    "select id, email, role, disabled, created_at, display_name, phone, line_id from users order by created_at, email",
  );
  const all = rows as UserRow[];
  let users = all;
  if (q) {
    const needle = q.toLowerCase();
    users = users.filter((u) => u.email.toLowerCase().includes(needle));
  }
  if (role) users = users.filter((u) => u.role === role);
  if (status) users = users.filter((u) => (status === "disabled") === u.disabled);
  if (sort === "created_desc") users = [...users].reverse();
  else if (sort === "email") users = [...users].sort((a, b) => a.email.localeCompare(b.email));
  const disabled = users.filter((u) => u.disabled).length;

  return (
    <AdminShell
      icon={UserCircleIcon}
      title="ผู้ใช้"
      subtitle={
        filtered
          ? `${users.length} จาก ${all.length} บัญชี · ปิดใช้งาน ${disabled}`
          : `${users.length} บัญชี · ปิดใช้งาน ${disabled}`
      }
      action={<CreateUserDialog />}
    >
      {/* One surface: the filter toolbar sits inside the list card, so the page reads
          controls-then-content instead of two equal boxes fighting for attention. */}
      <section aria-labelledby="user-list-heading" className="rounded-lg border border-border bg-surface">
        <h2 id="user-list-heading" className="sr-only">
          รายชื่อผู้ใช้
        </h2>
        <div className="border-b border-rule px-5 py-4">
          <FilterForm ariaLabel="กรองรายชื่อผู้ใช้" className="flex flex-wrap items-end gap-x-4 gap-y-3">
            <div className={FIELD}>
              <span className="text-sm font-bold text-fg">ค้นหาอีเมล</span>
              <Input name="q" type="search" defaultValue={q} placeholder="อีเมล…" className="w-full" />
            </div>
            <div className={FIELD}>
              <span className="text-sm font-bold text-fg">บทบาท</span>
              <FilterSelect
                name="role"
                value={role}
                ariaLabel="กรองตามบทบาท"
                className="w-full"
                options={[{ value: "", label: "ทุกบทบาท" }, ...ROLES.map((r) => ({ value: r, label: ROLE_THAI[r] }))]}
              />
            </div>
            <div className={FIELD}>
              <span className="text-sm font-bold text-fg">สถานะ</span>
              <FilterSelect
                name="status"
                value={status}
                ariaLabel="กรองตามสถานะ"
                className="w-full"
                options={[
                  { value: "", label: "ทุกสถานะ" },
                  { value: "active", label: "ใช้งาน" },
                  { value: "disabled", label: "ปิดใช้งาน" },
                ]}
              />
            </div>
            <div className={FIELD}>
              <span className="text-sm font-bold text-fg">เรียงตาม</span>
              <FilterSelect
                name="sort"
                value={sort}
                ariaLabel="เรียงลำดับ"
                className="w-full"
                options={Object.entries(SORTS).map(([value, label]) => ({ value, label }))}
              />
            </div>
          </FilterForm>
        </div>

        <Table className="min-w-full text-sm">
          <TableHeader className="text-left text-sm text-muted">
            <TableRow className="border-rule hover:bg-transparent">
              <TableHead className="px-3 py-3 sm:px-5 font-normal text-muted">บัญชีและช่องทางติดต่อ</TableHead>
              <TableHead className="px-3 py-3 sm:px-5 font-normal text-muted">บทบาท</TableHead>
              <TableHead className="px-3 py-3 sm:px-5 font-normal text-muted">สถานะ</TableHead>
              <TableHead className="hidden px-3 py-3 text-right font-normal text-muted sm:table-cell md:px-5">สร้างเมื่อ</TableHead>
              <TableHead className="px-3 py-3 sm:px-5 font-normal text-muted">
                <span className="sr-only">จัดการ</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => {
              // WHY: the UI hides self-lockout controls; the actions refuse them anyway.
              const self = u.id === me.id;
              return (
                <TableRow key={u.id} className="border-rule align-top hover:bg-transparent">
                  <TableCell className="px-3 py-3 sm:px-5 whitespace-nowrap">
                    <span className="flex min-h-11 flex-col justify-center">
                      <span className="font-bold text-fg">
                        {u.display_name ?? u.email}
                        {self && <span className="ml-2 font-normal text-muted">(คุณ)</span>}
                      </span>
                      {u.display_name && <span className="block break-all text-xs text-muted">{u.email}</span>}
                      <span className="text-xs text-muted">
                        {u.phone || u.line_id ? (
                          <>
                            {u.phone && (
                              <a href={`tel:${u.phone.replace(/[^0-9+]/g, "")}`} className="underline underline-offset-2 tabular-nums">
                                {u.phone}
                              </a>
                            )}
                            {u.phone && u.line_id && " · "}
                            {u.line_id && <>LINE {u.line_id}</>}
                          </>
                        ) : (
                          "ยังไม่มีช่องทางติดต่อ"
                        )}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell className="px-3 py-3 sm:px-5">
                    <span className="flex min-h-11 items-center">
                      <Badge className={ROLE_BADGE[u.role] ?? "bg-surface-2 text-fg"}>
                        {ROLE_THAI[u.role] ?? u.role}
                      </Badge>
                    </span>
                  </TableCell>
                  <TableCell className="px-3 py-3 sm:px-5">
                    <span className="flex min-h-11 items-center">
                      {u.disabled ? (
                        <Badge className="bg-danger-soft text-danger">ปิดใช้งาน</Badge>
                      ) : (
                        <Badge className="bg-on-soft text-on">ใช้งาน</Badge>
                      )}
                    </span>
                  </TableCell>
                  <TableCell className="hidden px-3 py-3 text-right text-muted tabular-nums sm:table-cell md:px-5">
                    <span className="flex min-h-11 items-center justify-end">{u.created_at.toISOString().slice(0, 10)}</span>
                  </TableCell>
                  <TableCell className="px-3 py-3 sm:px-5">
                    {/* All account configuration lives in one dialog; the row stays a single quiet icon. */}
                    <span className="flex min-h-11 items-center">
                      <UserConfigDialog
                        user={{ id: u.id, email: u.email, role: u.role, disabled: u.disabled }}
                        isSelf={self}
                      />
                    </span>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {users.length === 0 && (
          <p className="px-5 py-6 text-center text-sm text-muted">
            {filtered ? (
              <>
                ไม่มีบัญชีที่ตรงกับตัวกรอง{" "}
                <Link href="/admin/users" className="font-bold text-accent underline underline-offset-2">
                  ล้างตัวกรองทั้งหมด
                </Link>
              </>
            ) : (
              "ยังไม่มีบัญชีผู้ใช้"
            )}
          </p>
        )}
      </section>
    </AdminShell>
  );
}
