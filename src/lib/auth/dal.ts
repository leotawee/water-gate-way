import "server-only";
import type { Metadata } from "next";
import { cache } from "react";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { notFound, redirect } from "next/navigation";
import { getPendingMfaUser, getSessionUser, SESSION_COOKIE, type SessionUser } from "./session";
import { REMEMBER_COOKIE } from "./remember";

export const NOT_FOUND_TITLE = "ไม่พบหน้านี้";

type Role = SessionUser["role"];
const RANK: Record<Role, number> = { viewer: 0, operator: 1, admin: 2 };

export class AuthError extends Error {
  constructor(readonly code: "unauthenticated" | "forbidden") {
    super(code);
    this.name = "AuthError";
  }
}

// WHY: the real auth check (proxy.ts only looks for the cookie). cache() dedupes per request.
export const getUser = cache(async (): Promise<SessionUser | null> => {
  return getSessionUser((await cookies()).get(SESSION_COOKIE)?.value);
});

export const requireUser = cache(async (minRole: Role = "viewer"): Promise<SessionUser> => {
  const user = await getUser();
  if (!user) throw new AuthError("unauthenticated");
  // WHY: unknown role strings from the DB rank below viewer, so they fail closed.
  // WHY: an unknown minRole (typo, cast) ranks above admin, so the check denies instead of passing.
  if ((RANK[user.role] ?? -1) < (RANK[minRole] ?? Infinity)) throw new AuthError("forbidden");
  return user;
});

// WHY: a remember cookie means /login is not the right target — the restore endpoint rotates the
// token and mints a session; without the cookie it is /login as before.
async function unauthRedirect(next: string): Promise<string> {
  const jar = await cookies();
  const base = (await getPendingMfaUser(jar.get(SESSION_COOKIE)?.value))
    ? "/mfa"
    : jar.has(REMEMBER_COOKIE)
      ? "/api/auth/restore"
      : "/login";
  return `${base}?next=${encodeURIComponent(next)}`;
}

/** For server-component pages: unauthenticated -> redirect to /login or /api/auth/restore; other errors rethrow. */
export async function requirePageUser(next: string): Promise<SessionUser> {
  let user: SessionUser | null = null;
  try {
    user = await requireUser();
  } catch (e) {
    if (!(e instanceof AuthError)) throw e;
  }
  // WHY: redirect() throws; Next requires it outside the try block.
  if (!user) redirect(await unauthRedirect(next));
  return user;
}

/**
 * For role-gated pages: unauthenticated -> redirect (login or restore); logged in below `minRole` -> notFound().
 * WHY: a 404 does not reveal that the page exists to a role that cannot use it.
 */
async function requireRolePage(minRole: Role, next: string): Promise<SessionUser> {
  let user: SessionUser | null = null;
  try {
    user = await requireUser(minRole);
  } catch (e) {
    if (!(e instanceof AuthError)) throw e;
    if (e.code === "forbidden") notFound();
  }
  // WHY: redirect() and notFound() throw; both stay outside the try block.
  if (!user) redirect(await unauthRedirect(next));
  return user;
}

export const requireAdminPage = (next: string) => requireRolePage("admin", next);
export const requireOperatorPage = (next: string) => requireRolePage("operator", next);

/**
 * Tab title of a role-gated page: `export const generateMetadata = roleTitle("admin", "…")`.
 * WHY: a static title would name the page on the 404 that requireRolePage() uses to hide it.
 */
export const roleTitle = (minRole: Role, title: string) => async (): Promise<Metadata> => {
  const user = await getUser();
  return { title: user && (RANK[user.role] ?? -1) >= RANK[minRole] ? title : NOT_FOUND_TITLE };
};

export function authErrorResponse(e: unknown): NextResponse | null {
  if (!(e instanceof AuthError)) return null;
  return e.code === "unauthenticated"
    ? NextResponse.json({ error: "unauthorized" }, { status: 401 })
    : NextResponse.json({ error: "forbidden" }, { status: 403 });
}
