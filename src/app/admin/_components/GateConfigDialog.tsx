"use client";

import { useId, useState } from "react";
import { MapIcon } from "@solar-icons/react/linear/map";
import { Tuning4Icon } from "@solar-icons/react/linear/tuning-4";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import ActionForm from "./ActionForm";
import GateFields from "./GateFields";
import { setGateActive, updateGate } from "../actions";

type ConfigGate = {
  id: string;
  name?: string;
  location?: string;
  lat: number;
  lng: number;
  hasDevice: boolean;
  active: boolean;
};

/**
 * One dialog that configures one gate: its record (name/location/coords/device) and whether it
 * shows on the map — the row itself stays a single quiet icon. Every successful submit closes
 * the dialog; the list behind it refreshes via the actions' revalidatePath.
 */
export default function GateConfigDialog({ gate }: { gate: ConfigGate }) {
  const uid = useId();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const display = gate.name || gate.id;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="icon" aria-label={`จัดการประตูน้ำ ${display}`} title="จัดการประตูน้ำ">
          <Tuning4Icon aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent className="w-[min(60rem,calc(100vw-2rem))] sm:max-w-[60rem]">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-tint-blue text-accent">
              <MapIcon className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <DialogTitle className="truncate">{display}</DialogTitle>
              <p className="mt-0.5 truncate text-sm text-muted">
                {gate.id} · {gate.location || "ไม่ระบุที่ตั้ง"}
              </p>
            </div>
          </div>
        </DialogHeader>

        {/* WHY the hide form is separate and its button lives in the footer via `form=`: forms cannot nest,
            yet save and hide must sit together at the bottom. Save stays inside the edit form so its
            pending state is synced by ActionForm. */}
        <ActionForm action={updateGate} className="grid gap-5" onSuccess={close}>
          <input type="hidden" name="id" value={gate.id} />
          <GateFields
            name={gate.name}
            location={gate.location}
            lat={gate.lat}
            lng={gate.lng}
            hasDevice={gate.hasDevice}
          />
          <div className="flex flex-col-reverse gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="grid gap-1">
              <Button
                type="submit"
                form={`${uid}-active`}
                variant={gate.active ? "destructive" : "outline"}
                className="w-full sm:w-fit"
              >
                {gate.active ? "ซ่อนประตูน้ำนี้" : "แสดงประตูน้ำนี้"}
              </Button>
              {/* WHY: the wording must not suggest it closes the physical gate. */}
              <p className="text-xs text-muted">ซ่อนจากแผนที่และแดชบอร์ด ไม่มีผลกับประตูน้ำจริง</p>
            </div>
            <Button type="submit" className="sm:min-w-44">
              บันทึกการแก้ไข
            </Button>
          </div>
        </ActionForm>

        <ActionForm
          id={`${uid}-active`}
          action={setGateActive}
          className="hidden"
          confirm={
            gate.active
              ? `ซ่อน “${display}” จากแผนที่และแดชบอร์ด?`
              : `แสดง “${display}” บนแผนที่อีกครั้ง?`
          }
          confirmTone={gate.active ? "danger" : "info"}
          onSuccess={close}
        >
          <input type="hidden" name="id" value={gate.id} />
          <input type="hidden" name="active" value={gate.active ? "false" : "true"} />
        </ActionForm>
      </DialogContent>
    </Dialog>
  );
}
