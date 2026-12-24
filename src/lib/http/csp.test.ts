import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import { buildCsp } from "./csp";

const directive = (csp: string, name: string) => csp.split("; ").find((d) => d.startsWith(`${name} `))!;

describe("content security policy", () => {
  it("never allows inline or eval scripts in production", () => {
    const script = directive(buildCsp("abc", true), "script-src");
    expect(script).toContain("'nonce-abc'");
    expect(script).not.toContain("'unsafe-inline'");
    expect(script).not.toContain("'unsafe-eval'");
  });

  it("is sent with a fresh nonce on pages, redirects and API refusals", () => {
    const seen = ["/login", "/login", "/dashboard", "/api/control"].map((path) =>
      proxy(new NextRequest(`http://x${path}`)).headers.get("content-security-policy")!,
    );
    const nonces = seen.map((csp) => /'nonce-([^']+)'/.exec(csp)![1]);
    expect(new Set(nonces).size).toBe(4);
  });
});
