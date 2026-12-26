import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getUser, NOT_FOUND_TITLE, requirePageUser } from "@/lib/auth/dal";
import { getGate } from "@/lib/gatesDb";
import DashboardClient from "./DashboardClient";

type Props = { searchParams: Promise<{ [key: string]: string | string[] | undefined }> };

// The title and the page read the same row; one query per request.
const loadGate = cache(getGate);
const gateId = (raw: string | string[] | undefined) =>
  raw === undefined ? "gate-1" : typeof raw === "string" ? raw : undefined;

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  // WHY the user check: metadata is resolved apart from the page, so a logged-out visitor must not get a gate name here.
  const gate = (await getUser()) && (await loadGate(gateId((await searchParams).gate)));
  return { title: gate ? gate.name : NOT_FOUND_TITLE };
}

export default async function DashboardPage({ searchParams }: Props) {
  const { gate: raw } = await searchParams;
  const next = "/dashboard" + (typeof raw === "string" ? `?gate=${encodeURIComponent(raw)}` : "");

  // WHY: auth before the gate lookup, so a logged-out visitor always lands on /login.
  const user = await requirePageUser(next);
  // WHY: getGate returns active gates only, so an inactive gate 404s like a missing one.
  const gate = await loadGate(gateId(raw));
  if (!gate) notFound();

  return <DashboardClient gate={gate} role={user.role} />;
}
