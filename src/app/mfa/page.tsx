import type { Metadata } from "next";
import { LetterIcon } from "@solar-icons/react/linear/letter";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Wordmark } from "@/components/AppHeader";
import LogoutButton from "@/components/LogoutButton";
import { getUser } from "@/lib/auth/dal";
import { safeNext } from "@/lib/auth/safeNext";
import { getPendingMfaUser, SESSION_COOKIE } from "@/lib/auth/session";
import { sendMfaCode } from "@/lib/auth/mfa";
import MfaForm from "./MfaForm";

export const metadata: Metadata = { title: "ยืนยันตัวตนขั้นที่สอง" };

export default async function MfaPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const raw = (await searchParams).next;
  const next = safeNext(typeof raw === "string" ? raw : null);
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = await getPendingMfaUser(token);
  if (!user) redirect((await getUser()) ? next : "/login");
  const sent = await sendMfaCode(token!, user);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="flex justify-center">
          <h1>
            <Wordmark />
          </h1>
        </div>
        <div className="anim-rise-in mt-8 rounded-2xl border border-border bg-surface p-7 text-center shadow-sm">
          <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-tint-blue text-accent">
            <LetterIcon className="size-7" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-bold text-fg">ตรวจอีเมลของคุณ</h2>
          <p className="mt-1 text-sm text-muted">กรอกรหัสที่ส่งไปยัง</p>
          <p className="mb-6 break-all text-sm font-bold text-fg">{user.email}</p>
          <MfaForm next={next} failed={sent === "failed" || sent === "rate_limited"} />
        </div>
        <div className="mt-6 flex justify-center">
          <LogoutButton className="flex min-h-11 items-center gap-2 text-sm font-bold text-muted" />
        </div>
      </div>
    </main>
  );
}
