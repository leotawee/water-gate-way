"use server";

/**
 * ADR-001: self sign-up is closed (owner decision 2026-12-04, reversing commit 2bbcc95).
 * WHY refuse here and not just hide the link: a crafted POST must not create accounts either.
 * The page returns notFound(), so this state is only reachable by a direct POST.
 */
export type RegisterState = { error: "closed" } | undefined;

export async function register(_prev: RegisterState, _form: FormData): Promise<RegisterState> {
  return { error: "closed" };
}
