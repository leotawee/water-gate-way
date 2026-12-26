import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requirePageUser } from "@/lib/auth/dal";
import AppHeader from "@/components/AppHeader";
import ProfileForm from "./ProfileForm";

export const metadata: Metadata = { title: "โปรไฟล์ของฉัน" };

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

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <AppHeader active="profile" role={user.role} />
      <main id="main" className="mx-auto w-full max-w-2xl flex-1 px-4 pt-6 pb-12 sm:px-6">
        <h1 className="text-[22px] leading-tight font-bold text-fg">
          โปรไฟล์ของฉัน
        </h1>

        <section
          aria-labelledby="profile-edit-heading"
          className="mt-8 rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-7"
        >
          <h2
            id="profile-edit-heading"
            className="mb-3 text-lg font-bold text-fg"
          >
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
      </main>
    </div>
  );
}
