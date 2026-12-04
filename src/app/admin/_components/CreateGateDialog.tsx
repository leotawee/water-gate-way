"use client";

import { useState } from "react";
import { MapPointAddIcon } from "@solar-icons/react/linear/map-point-add";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import ActionForm from "./ActionForm";
import GateFields from "./GateFields";
import RequiredMark from "./RequiredMark";
import { createGate } from "../actions";

/** The create-gate form: an icon trigger in the page header, or a labelled button in the empty state.
 *  `suggestedNumber` is the next free number (max existing + 1, retired ids never reused). */
export default function CreateGateDialog({
  suggestedNumber,
  variant = "icon",
}: {
  suggestedNumber?: number;
  variant?: "icon" | "button";
}) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {variant === "icon" ? (
          <Button variant="outline" size="icon" aria-label="เพิ่มประตูน้ำใหม่" title="เพิ่มประตูน้ำ">
            <MapPointAddIcon aria-hidden="true" />
          </Button>
        ) : (
          <Button className="gap-2">
            <MapPointAddIcon aria-hidden="true" />
            เพิ่มประตูน้ำแรก
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="w-[min(60rem,calc(100vw-2rem))] sm:max-w-[60rem]">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-tint-blue text-accent">
              <MapPointAddIcon className="size-5" aria-hidden="true" />
            </span>
            <DialogTitle>เพิ่มประตูน้ำ</DialogTitle>
          </div>
        </DialogHeader>

        <ActionForm
          action={createGate}
          className="grid gap-4"
          confirm="ยืนยันเพิ่มประตูน้ำนี้?"
          confirmTone="info"
          onSuccess={() => setOpen(false)}
          resetOnSuccess
        >
          <GateIdField suggested={suggestedNumber} />
          <GateFields />
          <div className="flex justify-end border-t border-border pt-4">
            <Button type="submit" className="w-full sm:w-auto sm:min-w-44">
              เพิ่มประตูน้ำ
            </Button>
          </div>
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}

/** The id field: a fixed `gate-` prefix and the number. WHY a separate component: DialogContent
 *  unmounts on close, so this state re-initializes on every open and always shows the server's
 *  latest suggestion — no effect needed. */
function GateIdField({ suggested }: { suggested?: number }) {
  const [num, setNum] = useState(suggested !== undefined ? String(suggested) : "");
  const numValid = /^[0-9]{1,4}$/.test(num) && num !== "0";

  return (
          <div className="grid gap-1.5 sm:max-w-sm">
            <Label htmlFor="create-gate-number">
              รหัส <RequiredMark />
            </Label>
            <div className="flex" aria-hidden="false">
              {/* WHY a fixed prefix: the server requires `gate-N`; the only thing a person chooses is the number. */}
              <span
                aria-hidden="true"
                className="flex min-h-11 items-center rounded-l-md border border-r-0 border-control bg-surface-2 px-3 text-base font-bold text-muted md:text-sm"
              >
                gate-
              </span>
              <input type="hidden" name="id" value={numValid ? `gate-${num}` : ""} />
              <Input
                id="create-gate-number"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder={suggested !== undefined ? String(suggested) : "1"}
                required
                pattern="[0-9]{1,4}"
                maxLength={4}
                title="ตัวเลข 1–4 หลัก เช่น 2"
                value={num}
                onChange={(e) =>
                  // WHY strip leading zeros: 007 must never become gate-007 — a second PK for the
                  // same number splits one cabinet's history across two ids.
                  setNum(e.target.value.replace(/[^0-9]/g, "").replace(/^0+(?=[0-9])/, "").slice(0, 4))
                }
                className="rounded-l-none"
                aria-describedby="gate-id-rule"
              />
            </div>
            <span id="gate-id-rule" className="text-xs text-muted">
              แก้ไม่ได้หลังสร้าง — ระบบแนะนำเลขถัดไปที่ยังว่างให้แล้ว
            </span>
          </div>
  );
}
