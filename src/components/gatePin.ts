import type { Gate } from "@/lib/gates";

/** Builds one popup: name, location, dashboard button.
 *  WHY DOM API + textContent everywhere: gate names are admin-entered DB data — innerHTML would
 *  be a stored-XSS sink. */
export function buildPopup(gate: Gate & { location?: string }, onOpen: () => void): HTMLElement {
  const root = document.createElement("div");
  root.className = "wg-popup";

  const name = document.createElement("div");
  // WHY wg-popup-name: globals.css reserves the top-right corner for MapLibre's × on this row only.
  name.className = "wg-popup-name text-sm font-bold text-fg";
  name.textContent = gate.name;
  root.append(name);

  if (gate.location) {
    const location = document.createElement("div");
    location.className = "mt-0.5 text-xs text-muted";
    location.textContent = gate.location;
    root.append(location);
  }

  const open = document.createElement("button");
  open.type = "button";
  open.textContent = "เปิดแดชบอร์ด";
  open.addEventListener("click", onOpen);
  root.append(open);

  return root;
}

/** Solid pin = device installed, hollow = not installed (never online/offline); a real touch target. */
export function createPin(gate: Gate & { location?: string }): HTMLElement {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "wg-pin";
  el.setAttribute(
    "aria-label",
    `${gate.name} เปิดแดชบอร์ด${gate.hasDevice ? "" : " (ยังไม่ติดตั้งอุปกรณ์)"}`,
  );
  const body = document.createElement("span");
  body.className = `wg-pin-body ${gate.hasDevice ? "wg-pin-on" : "wg-pin-off"}`;
  const label = document.createElement("span");
  label.className = "wg-pin-name";
  label.textContent = gate.name;
  el.append(body, label);
  return el;
}
