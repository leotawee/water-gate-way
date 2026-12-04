import type { Metadata } from "next";
import Link from "next/link";
import ResetForm from "./ResetForm";

export const metadata: Metadata = { title: "ตั้งรหัสผ่านใหม่" };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { token } = await searchParams;
  const valid = typeof token === "string" && token.length > 0;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-4 py-10">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-bold text-fg">ตั้งรหัสผ่านใหม่</h1>
        {valid ? (
          <div className="mt-6 rounded-2xl border border-border bg-surface p-7 shadow-sm">
            <ResetForm token={token} />
          </div>
        ) : (
          <>
            {/* WHY a plain missing-token state, not an error: visiting without a token is not an attack signal. */}
            <p className="mt-2 text-sm text-muted">ลิงก์นี้ไม่สมบูรณ์ ขอลิงก์ใหม่จากหน้า “ลืมรหัสผ่าน”</p>
            <p className="mt-4 text-sm">
              <Link href="/forgot-password" className="font-bold text-accent underline underline-offset-2">
                ไปหน้าลืมรหัสผ่าน
              </Link>
            </p>
          </>
        )}
      </div>
    </main>
  );
}
