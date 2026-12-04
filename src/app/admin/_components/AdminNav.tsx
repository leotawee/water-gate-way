"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DocumentTextIcon } from "@solar-icons/react/linear/document-text";
import { Grid2x2Icon } from "@solar-icons/react/linear/grid-2x2";
import { MapIcon } from "@solar-icons/react/linear/map";
import { UserCircleIcon } from "@solar-icons/react/linear/user-circle";
const TABS = [
  { href: "/admin", label: "ภาพรวม", short: "ภาพรวม", icon: Grid2x2Icon },
  { href: "/admin/users", label: "ผู้ใช้", short: "ผู้ใช้", icon: UserCircleIcon },
  { href: "/admin/gates", label: "ประตูน้ำ", short: "ประตูน้ำ", icon: MapIcon },
  // WHY the short form: at 375px the full label pushed the tab bar 74px past the viewport and
  // the last tab was cut mid-glyph with no scroll affordance.
  { href: "/admin/logs", label: "บันทึกเหตุการณ์", short: "บันทึก", icon: DocumentTextIcon },
] as const;

/** Admin sub-navigation as tabs. "/admin" matches only exactly; the other tabs match their prefix. */
export default function AdminNav() {
  const pathname = usePathname();
  return (
    // WHY: overflow-x-auto alone makes overflow-y auto too (CSS rule); the old -mb-px underline and the
    // inline line box overflowed by a few px and showed a vertical scrollbar. Clip y; tabs still scroll sideways.
    <nav aria-label="ส่วนของผู้ดูแลระบบ" className="overflow-x-auto overflow-y-hidden border-b border-border">
      <ul className="flex min-w-max gap-1">
        {TABS.map((tab) => {
          const current = tab.href === "/admin" ? pathname === "/admin" : pathname.startsWith(tab.href);
          return (
            <li key={tab.href} className="flex">
              <Link
                href={tab.href}
                aria-current={current ? "page" : undefined}
                className={`flex min-h-11 cursor-pointer items-center gap-2 border-b-2 px-3 text-sm font-bold transition-colors duration-150 ${
                  current ? "border-fg text-fg" : "border-transparent text-muted hover:border-control hover:text-fg"
                }`}
              >
                <tab.icon className="size-4 shrink-0" aria-hidden="true" />
                {/* WHY two spans: phones get the short form, sm+ the full one (see TABS note). */}
                <span className="sm:hidden">{tab.short}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
