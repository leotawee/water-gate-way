"use client";

// WHY a modal: the profile edit is a brief task that can start from any page; a nav item that
// opens a dialog keeps the operator in context instead of navigating away (Leo's one-button-modal
// preference). The /profile route stays as the deep link target.
import { useEffect, useState } from "react";
import { UserIcon } from "@solar-icons/react/linear/user";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import ProfileForm from "@/app/profile/ProfileForm";
import { fetchProfile } from "@/app/profile/actions";
import type { ProfileRow } from "@/app/profile/ProfileForm";

/** The profile nav item: same look as the other nav items, but it opens the edit dialog. */
export default function ProfileModalButton({ current }: { current: boolean }) {
  const [open, setOpen] = useState(false);
  const [row, setRow] = useState<ProfileRow | "loading" | "failed">("loading");

  useEffect(() => {
    if (!open) return;
    let live = true;
    // WHY not a synchronous reset: React 19 flags setState-in-effect; "loading" is what an
    // unset row renders as, so resetting after the fetch resolves is enough.
    fetchProfile().then((r) => {
      if (live) setRow(r ?? "failed");
    });
    return () => {
      live = false;
    };
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        aria-label="โปรไฟล์"
        aria-current={current ? "page" : undefined}
        className={`inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 text-sm transition-colors duration-(--dur-fast) ${
          current ? "bg-tint-blue font-bold text-accent" : "text-muted pointer-fine:hover:bg-surface-2 pointer-fine:hover:text-fg"
        }`}
      >
        <UserIcon className="size-4 shrink-0" aria-hidden="true" />
        <span className="sr-only sm:not-sr-only">โปรไฟล์</span>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>โปรไฟล์ของฉัน</DialogTitle>
        </DialogHeader>
        {row === "loading" ? (
          <p className="text-sm text-muted">กำลังโหลดโปรไฟล์…</p>
        ) : row === "failed" || row === null ? (
          <p className="text-sm text-danger">โหลดข้อมูลโปรไฟล์ไม่สำเร็จ ปิดแล้วลองเปิดใหม่</p>
        ) : (
          <ProfileForm row={row} />
        )}
      </DialogContent>
    </Dialog>
  );
}
