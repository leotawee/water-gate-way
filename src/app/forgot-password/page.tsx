import type { Metadata } from "next";
import Link from "next/link";
import ForgotForm from "./ForgotForm";

export const metadata: Metadata = { title: "ลืมรหัสผ่าน" };

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { sent } = await searchParams;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-4 py-10">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-bold text-fg">ลืมรหัสผ่าน</h1>
        {sent === "1" ? (
          <>
            {/* WHY the same wording regardless of whether the email matched: no enumeration. */}
            <p role="status" className="mt-4 rounded-md bg-on-soft px-3 py-2 text-sm text-on">
              ถ้าอีเมลนี้มีบัญชีในระบบ เราได้ส่งลิงก์ตั้งรหัสผ่านใหม่ไปแล้ว ลิงก์ใช้ได้ 30 นาที
            </p>
            <p className="mt-4 text-sm text-muted">
              ไม่พบเมล? ดูโฟลเดอร์ Spam หรือ{" "}
              <Link href="/login" className="font-bold text-accent underline underline-offset-2">
                กลับไปเข้าสู่ระบบ
              </Link>
            </p>
          </>
        ) : (
          <>
            <p className="mt-2 text-sm text-muted">ใส่อีเมลของบัญชี เราจะส่งลิงก์ตั้งรหัสผ่านใหม่ให้</p>
            <div className="mt-6 rounded-2xl border border-border bg-surface p-7 shadow-sm">
              <ForgotForm />
            </div>
            <p className="mt-4 text-sm text-muted">
              <Link href="/login" className="font-bold text-accent underline underline-offset-2">
                กลับไปเข้าสู่ระบบ
              </Link>
            </p>
          </>
        )}
      </div>
    </main>
  );
}
