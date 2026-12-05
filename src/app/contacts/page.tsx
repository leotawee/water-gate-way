import type { Metadata } from "next";
import Link from "next/link";
import { requireOperatorPage } from "@/lib/auth/dal";
import { listContacts } from "@/lib/contacts";
import AppHeader from "@/components/AppHeader";
import { PhoneIcon } from "@solar-icons/react/linear/phone";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = { title: "ติดต่อเจ้าหน้าที่" };

const ROLE_THAI = { admin: "ผู้ดูแลระบบ", operator: "ผู้ควบคุม" } as const;

export default async function ContactsPage() {
  const user = await requireOperatorPage("/contacts");
  const contacts = await listContacts();

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <AppHeader active="contacts" role={user.role} />
      <main id="main" className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center space-y-5 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-xl font-bold text-fg sm:text-2xl">ติดต่อเจ้าหน้าที่</h1>
          <p className="text-sm text-muted">ผู้ดูแลระบบและผู้ควบคุมที่ติดต่อได้ ถ้ายังไม่มีเบอร์ของคุณ เพิ่มได้ที่ <Link href="/profile" className="font-bold text-accent underline underline-offset-2">โปรไฟล์</Link></p>
        </div>
        {contacts.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-surface px-6 py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-2 text-muted">
              <PhoneIcon size={24} />
            </span>
            <h2 className="text-base font-bold text-fg">ยังไม่มีช่องทางติดต่อ</h2>
            <p className="max-w-sm text-sm text-muted">
              ช่องทางติดต่อมาจากเบอร์และ LINE ที่แต่ละคนกรอกไว้ในโปรไฟล์ของตนเอง
              {user.role !== "viewer" ? (
                <>
                  {" "}เพิ่มของคุณได้ที่{" "}
                  <Link href="/profile" className="font-bold text-accent underline underline-offset-2">
                    โปรไฟล์
                  </Link>
                </>
              ) : null}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-rule rounded-2xl border border-border bg-surface">
            {contacts.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 sm:px-5">
                <span className="flex min-h-11 items-center gap-2 font-bold text-fg">
                  {c.name ?? "ไม่ระบุชื่อ"}
                  <Badge className={c.role === "admin" ? "bg-tint-blue text-accent" : "bg-surface-2 text-fg"}>{ROLE_THAI[c.role]}</Badge>
                </span>
                <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
                  {c.phone ? (
                    <a href={`tel:${c.phone.replace(/[^0-9+]/g, "")}`} className="inline-flex min-h-11 items-center font-bold text-accent underline underline-offset-2 tabular-nums">
                      {c.phone}
                    </a>
                  ) : null}
                  {c.lineId ? <span>LINE {c.lineId}</span> : null}
                  {!c.phone && !c.lineId ? <span>ยังไม่มีช่องทางติดต่อ</span> : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
