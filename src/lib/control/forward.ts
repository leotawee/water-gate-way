import "server-only";
import { publish } from "@/lib/telemetry/broker";
import { commandTopicFor } from "@/lib/telemetry/topics";
import type { Command } from "./commands";

// Publishes one command through the server's own MQTT connection (the "nextjs" broker account).
// The Pi's cmd_node expects the bare 2-character string (no JSON, no newline), the same payload
// the old browser client published. gate-1 rides the legacy `stm32/cmd` topic (see topics.ts);
// other gates get their own `stm32/<gateId>/cmd`.
// "sent" means the broker connection took the bytes; delivery to the Pi is not confirmed, the
// status stream shows the effect.
export async function forwardCommand(gateId: string, cmd: Command): Promise<"sent" | "failed"> {
  try {
    return (await publish(commandTopicFor(gateId), cmd)) ? "sent" : "failed";
  } catch (e) {
    console.error("[control/forward] publish failed:", e instanceof Error ? e.message : "unknown");
    return "failed";
  }
}
