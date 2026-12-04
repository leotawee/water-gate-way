import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Wordmark } from "@/components/AppHeader";
import { db } from "@/lib/db";
import { googleConfig } from "@/lib/auth/google";
import { REMEMBER_COOKIE } from "@/lib/auth/remember";
import { SESSION_COOKIE } from "@/lib/auth/session";
import LoginForm from "./LoginForm";

export const metadata: Metadata = { title: "เข้าสู่ระบบ" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { next, google, reset, r } = await searchParams;
  // ADR-002: show "ลืมรหัสผ่าน?" only when the whole path works — key set AND the table exists.
  // WHY unqualified to_regclass: production migrations run with search_path=wgw,public (deploy README),
  // so a public.-qualified name would never resolve there. WHY try/catch: a DB hiccup must not
  // take /login down — the failure mode is a hidden link, which is safe.
  let resetReady = false;
  try {
    resetReady =
      !!process.env.RESEND_API_KEY &&
      !!(await db.query("select to_regclass('password_resets') as t")).rows[0]?.t;
  } catch {
    resetReady = false;
  }
  // WHY: a remember cookie with r != 0 should be redeemed, not show the form; r=0 marks a failed restore.
  // A live session cookie means the visitor is already in, so nothing is redeemed (no pointless rotation).
  const jar = await cookies();
  if (r !== "0" && jar.has(REMEMBER_COOKIE) && !jar.has(SESSION_COOKIE)) {
    redirect(`/api/auth/restore?next=${encodeURIComponent(typeof next === "string" ? next : "")}`);
  }
  // safeNext() in the action validates this; here it is only passed through.
  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-4 py-10">
      <div className="w-full max-w-sm">
        <h1>
          <Wordmark />
        </h1>
        <p className="mt-2 text-sm text-muted">ระดับน้ำ ปั๊ม และกล้องของประตูน้ำ</p>
        <div className="mt-6 rounded-lg border border-border bg-surface p-6">
          <h2 className="mb-5 text-base font-bold text-fg">เข้าสู่ระบบ</h2>
          {/* WHY: the same notice for a new account and an existing email, so it reveals nothing. */}
          {reset === "1" && (
            <p role="status" className="anim-rise-in mb-5 rounded-md bg-on-soft px-3 py-2 text-sm text-on">
              ตั้งรหัสผ่านใหม่แล้ว เข้าสู่ระบบด้วยรหัสผ่านใหม่ได้เลย
            </p>
          )}
          {google && (
            <p role="status" className="anim-rise-in mb-5 rounded-md bg-warn-soft px-3 py-2 text-sm text-warn">
              {google === "429" ? "พยายามบ่อยเกินไป ลองอีกครั้งในอีกสักครู่" : "เข้าสู่ระบบด้วย Google ไม่สำเร็จ ลองอีกครั้ง"}
            </p>
          )}
          <LoginForm next={typeof next === "string" ? next : ""} />
          {(() => {
            const cfg = googleConfig();
            if (!cfg) return null;
            const href = `/api/auth/google${typeof next === "string" && next ? `?next=${encodeURIComponent(next)}` : ""}`;
            return (
              <>
                <div className="my-4 flex items-center gap-3 text-xs text-muted">
                  <span className="h-px flex-1 bg-border" /> หรือ <span className="h-px flex-1 bg-border" />
                </div>
                <a
                  href={href}
                  className="flex min-h-11 items-center justify-center gap-2 rounded-md border border-control bg-surface px-4 text-sm font-bold text-fg transition-colors duration-(--dur-fast) pointer-fine:hover:bg-surface-2"
                >
                  {/* WHY inline SVG: one brand mark, no dependency, fixed brand colors. */}
                  <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
                    <path fill="#4285F4" d="M23.5 12.3c0-.9-.1-1.5-.3-2.2H12v4.1h6.5c-.1 1.1-.8 2.7-2.4 3.8l3.7 2.9c2.2-2 3.7-5 3.7-8.6z" />
                    <path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.7-2.9c-1 .7-2.4 1.2-4.2 1.2-3.2 0-5.9-2.1-6.8-5H1.3v3C3.3 21.3 7.3 24 12 24z" />
                    <path fill="#FBBC05" d="M5.2 14.4c-.2-.7-.4-1.5-.4-2.4s.1-1.7.4-2.4v-3H1.3C.5 8.2 0 10 0 12s.5 3.8 1.3 5.4l3.9-3z" />
                    <path fill="#EA4335" d="M12 4.7c1.8 0 3 .8 3.7 1.4l2.7-2.6C16.6 1.9 14.2 1 12 1 7.3 1 3.3 3.7 1.3 7.6l3.9 3c.9-2.9 3.6-5.9 6.8-5.9z" />
                  </svg>
                  เข้าสู่ระบบด้วย Google
                </a>
              </>
            );
          })()}

        </div>
        <p className="mt-4 text-sm text-muted">
          {resetReady && (
            <Link href="/forgot-password" className="font-bold text-fg underline underline-offset-2 hover:no-underline">
              ลืมรหัสผ่าน?
            </Link>
          )}{" "}
          {/* ADR-001: self sign-up is closed; the way in is an admin-created account. */}
          ยังไม่มีบัญชี? ติดต่อผู้ดูแลระบบของคุณ
        </p>
      </div>
    </main>
  );
}
