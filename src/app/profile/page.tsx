import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePageUser } from "@/lib/auth/dal";
import AppHeader from "@/components/AppHeader";
import ProfileForm from "./ProfileForm";

export const metadata: Metadata = { title: "โปรไฟล์ของฉัน" };

const THAI_TIME = new Intl.DateTimeFormat("th-TH", {
  timeZone: "Asia/Bangkok",
  dateStyle: "short",
  timeStyle: "short",
  hour12: false,
});

// Audit rows store machine codes; show known ones in Thai, keep unknown codes as-is.
const ACTION_TH: Record<string, string> = {
  "login.ok": "เข้าสู่ระบบ",
  "login.fail": "เข้าสู่ระบบไม่สำเร็จ",
  "profile.update": "แก้ไขโปรไฟล์",
  "password.reset": "รีเซ็ตรหัสผ่าน",
  logout: "ออกจากระบบ",
};
const DETAIL_TH: Record<string, string> = {
  invalid_credentials: "อีเมลหรือรหัสผ่านไม่ถูกต้อง",
  disabled: "บัญชีถูกปิดใช้งาน",
  google: "ผ่าน Google",
};

type ActivityRow = { action: string; detail: string; created_at: string };

// WHY: the activity list renders as a right rail on lg and a collapsed <details> below the
// form on phones, so the long log never forces page scrolling (Leo, 2026-12-05).
function ActivityCard({ activity, isAdmin }: { activity: ActivityRow[]; isAdmin: boolean }) {
  return (
    <section aria-label="กิจกรรมล่าสุดของคุณ" className="h-full rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-7">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-fg">กิจกรรมล่าสุดของคุณ</h2>
        {isAdmin && (
          <Link
            href="/admin/logs"
            className="text-sm font-bold text-fg underline underline-offset-2 hover:no-underline"
          >
            ดูทั้งหมด (ผู้ดูแล)
          </Link>
        )}
      </div>
      <ul className="mt-3 space-y-2">
        {activity.length === 0 && <li className="text-sm text-muted">ยังไม่มีกิจกรรมที่บันทึก</li>}
        {activity.map((a: ActivityRow, i) => (
          <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-1 text-sm">
            <span className={`font-bold ${ACTION_TH[a.action] ? "text-fg" : "text-muted"}`}>
              {ACTION_TH[a.action] ?? a.action}
            </span>
            <span className="text-muted">
              {a.detail ? `${DETAIL_TH[a.detail] ?? a.detail} · ` : ""}
              {THAI_TIME.format(new Date(a.created_at))}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function ProfilePage() {
  const user = await requirePageUser("/profile");

  const { rows: profileRows } = await db.query(
    `select display_name, phone, line_id, email, role,
            (avatar_webp is not null) as has_avatar,
            (extract(epoch from avatar_updated_at) * 1000)::bigint as avatar_version
     from users where id = $1`,
    [user.id],
  );
  const profile = profileRows[0] as
    | {
        display_name: string | null;
        phone: string | null;
        line_id: string | null;
        email: string;
        role: string;
        has_avatar: boolean;
        avatar_version: string;
      }
    | undefined;

  const { rows: activity } = await db.query(
    "select action, detail, created_at from action_audit where user_id = $1 order by created_at desc limit 10",
    [user.id],
  );

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <AppHeader active="profile" role={user.role} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-12 sm:px-6">
        <h1 className="text-[22px] leading-tight font-bold text-fg">โปรไฟล์ของฉัน</h1>

        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section aria-labelledby="profile-edit-heading" className="rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-7">
          <h2 id="profile-edit-heading" className="mb-3 text-lg font-bold text-fg">
            แก้ไขโปรไฟล์
          </h2>
          {profile ? (
            <ProfileForm
              row={{
                email: profile.email,
                role: profile.role,
                display_name: profile.display_name,
                phone: profile.phone,
                line_id: profile.line_id,
                hasAvatar: profile.has_avatar,
                avatarVersion: profile.avatar_version,
              }}
            />
          ) : (
            <p className="text-sm text-danger">โหลดข้อมูลโปรไฟล์ไม่สำเร็จ</p>
          )}
        </section>

          {/* Desktop: the log lives in a right rail, sticky beside the form. */}
          <aside className="hidden lg:block">
            <ActivityCard activity={activity as ActivityRow[]} isAdmin={user.role === "admin"} />
          </aside>
        </div>

        {/* Phone: same log, collapsed so the page stays short. */}
        <details className="mt-6 lg:hidden">
          <summary className="cursor-pointer select-none rounded-2xl border border-border bg-surface px-5 py-4 text-lg font-bold text-fg shadow-sm">
            กิจกรรมล่าสุดของคุณ
          </summary>
          <div className="mt-3">
            <ActivityCard activity={activity as ActivityRow[]} isAdmin={user.role === "admin"} />
          </div>
        </details>
      </main>
    </div>
  );
}
