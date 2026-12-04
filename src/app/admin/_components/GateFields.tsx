"use client";

import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import GateLocationPicker from "@/components/GateLocationPicker";
import RequiredMark from "./RequiredMark";

/** Shared field set for gate create and edit. The id is fixed once created (edit sends it as a hidden field).
 *  The red asterisk marks required fields; each of those inputs also carries the real `required` attribute.
 *  WHY useId: this renders once in the create dialog and once per row in the edit list — literal ids
 *  would collide across the page. */
export default function GateFields({
  name,
  location,
  lat,
  lng,
  hasDevice,
}: {
  name?: string;
  location?: string;
  lat?: number;
  lng?: number;
  hasDevice?: boolean;
}) {
  const uid = useId();
  const id = (field: string) => `${uid}-${field}`;

  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:gap-x-6">
      <div className="grid gap-1.5 lg:col-start-2">
        <Label htmlFor={id("name")}>
          ชื่อ <RequiredMark />
        </Label>
        <Input id={id("name")} name="name" required maxLength={100} defaultValue={name} />
      </div>
      <div className="grid gap-1.5 lg:col-start-2">
        <Label htmlFor={id("location")}>ที่ตั้ง</Label>
        <Input id={id("location")} name="location" maxLength={200} defaultValue={location} />
      </div>
      {/* WHY no `required` here: GateLocationPicker owns the two real lat/lng inputs and their validation. */}
      <GateLocationPicker lat={lat} lng={lng} />
      <div className="grid gap-1 lg:col-start-2">
        <label className="flex min-h-11 items-center gap-2 text-sm font-bold text-fg">
          <input name="hasDevice" type="checkbox" defaultChecked={hasDevice} className="size-4 accent-fg" />
          มีอุปกรณ์ติดตั้งแล้ว
        </label>
        <p className="text-xs text-muted">
          ติ๊กเมื่อบอร์ด STM32 และกล้องพร้อมใช้ — เปิดแล้วหน้า dashboard ของประตูนี้จะแสดงข้อมูลสดและปุ่มควบคุม
        </p>
      </div>
    </div>
  );
}
