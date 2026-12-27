import type { PanelCommand } from "@/lib/control/commands";
import { isModeCommand, isWatchCommand } from "@/lib/control/commands";
import type { GateMode, GateStatus } from "@/lib/telemetry/parseStatus";

type Devices = GateStatus["devices"];
type DeviceKey = keyof Devices;
export type Key = DeviceKey | "mode" | "watch";

/** Which row a command belongs to: the first letter names the device (P1 → pump … R1 → relay1); a mode word is "mode". */
export function keyOf(cmd: PanelCommand): Key {
  if (isWatchCommand(cmd)) return "watch";
  if (isModeCommand(cmd)) return "mode";
  switch (cmd[0]) {
    case "P":
      return "pump";
    case "A":
      return "alarm";
    case "L":
      return "light";
    default:
      return "relay1";
  }
}

export type Note =
  | { cmd: PanelCommand; phase: "waiting" | "timeout" | "confirmed"; at: number }
  /** The command was refused or never got through; `reason` is the Thai text for the row. */
  | { cmd: PanelCommand; phase: "failed"; reason: string; at: number };
export type Notes = Partial<Record<Key, Note>>;

/** Does the device report what this note asked for? */
function reached(note: Note, devices: Devices | null, mode: GateMode | null): boolean {
  if (isWatchCommand(note.cmd)) return false; // the server's own switch, never a device state
  if (isModeCommand(note.cmd)) return mode === note.cmd;
  const key = keyOf(note.cmd) as DeviceKey;
  return devices !== null && devices[key] === note.cmd.endsWith("1");
}

/** Marks waiting or timed-out notes whose target the device now reports as confirmed.
 *  WHY timeout too: a late device report must clear the red "did not answer" line.
 *  A failed note is dropped instead: nothing was confirmed, but there is nothing left to retry either.
 *  Returns `notes` itself when nothing changed, so a render-time caller can skip setState. */
export function settleNotes(notes: Notes, devices: Devices | null, mode: GateMode | null): Notes {
  let next = notes;
  for (const k of Object.keys(notes) as Key[]) {
    const n = notes[k];
    if (!n || n.phase === "confirmed" || !reached(n, devices, mode)) continue;
    if (next === notes) next = { ...notes };
    if (n.phase === "failed") delete next[k];
    else next[k] = { ...n, phase: "confirmed" };
  }
  return next;
}
