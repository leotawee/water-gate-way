import { notFound } from "next/navigation";

// ADR-001: self sign-up is closed (owner decision 2026-12-04, reversing commit 2bbcc95).
// The page 404s instead of explaining, so it does not reveal that accounts can be created;
// the server action refuses direct POSTs the same way. Files stay so it can be re-opened.
export default function RegisterPage() {
  notFound();
}
