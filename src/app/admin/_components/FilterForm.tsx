"use client";

import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/**
 * The filter bar for admin lists: filters live in the URL — shareable, back-button safe, applied
 * on the server — but a change calls router.push() instead of submitting a GET form, so the swap
 * is a client transition (ViewTransition fade) and never reloads the document.
 * FilterSelect submits as soon as a value changes; a text field submits after a short pause.
 */
const FilterFormContext = createContext<{ submit: () => void } | null>(null);

/** One label grammar for every admin toolbar: bold ink on the label tier (the users/logs style,
 *  which the gates page now shares). */
export const FIELD_LABEL = "text-sm font-bold text-fg";

export default function FilterForm({
  ariaLabel,
  className,
  children,
}: {
  ariaLabel: string;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();

  const submit = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const form = ref.current;
    if (!form) return;
    // Same serialization rule a GET form uses: named controls only, empty values omitted —
    // so a cleared field removes its param from the URL, exactly like the old native submit.
    const params = new URLSearchParams();
    for (const el of Array.from(form.elements)) {
      if (!(el instanceof HTMLInputElement) && !(el instanceof HTMLSelectElement)) continue;
      if (!el.name || el.disabled || !el.value) continue;
      params.set(el.name, el.value);
    }
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  }, [pathname, router]);

  // Back, forward and "clear all" change the URL without touching these uncontrolled fields; follow it.
  // WHY skip while a submit is pending: the user is typing and the URL is the older of the two.
  useEffect(() => {
    if (timer.current) return;
    for (const el of ref.current?.querySelectorAll<HTMLInputElement>("input:not([type=hidden])[name]") ?? []) {
      const value = search.get(el.name) ?? "";
      if (el.value !== value) el.value = value;
    }
  }, [search]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return (
    <FilterFormContext.Provider value={{ submit }}>
      <form
        ref={ref}
        aria-label={ariaLabel}
        className={className}
        onSubmit={(e) => {
          // Enter in a text field lands here; route it through the same client transition.
          e.preventDefault();
          submit();
        }}
        onChange={(e) => {
          // Selects submit themselves through FilterSelect. WHY everything else waits: typing a year
          // passes through valid dates (0002, 0020 …), and a time being retyped is briefly empty.
          if (!(e.target instanceof HTMLInputElement)) return;
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(submit, 400);
        }}
      >
        {children}
      </form>
    </FilterFormContext.Provider>
  );
}

const ALL = "__all__";

type Option = { value: string; label: string };

/** Radix Select wired into the URL state. Radix forbids an empty-string item value, so this carries
 *  the value in its own hidden input ("__all__" serializes as "" = filter off) and submits on change.
 *  `key` on Select remounts it when the URL value changes elsewhere, keeping the visible label in
 *  sync with server state. */
export function FilterSelect({
  name,
  value,
  options,
  ariaLabel,
  className,
}: {
  name: string;
  /** Current URL value; "" means the filter is off. */
  value: string;
  options: Option[];
  ariaLabel: string;
  className?: string;
}) {
  const ctx = useContext(FilterFormContext);
  const hiddenRef = useRef<HTMLInputElement>(null);
  const current = value || "";

  return (
    <>
      <input type="hidden" name={name} value={current} ref={hiddenRef} />
      <Select
        key={current}
        defaultValue={current === "" ? ALL : current}
        onValueChange={(v) => {
          if (hiddenRef.current) hiddenRef.current.value = v === ALL ? "" : v;
          ctx?.submit();
        }}
      >
        <SelectTrigger aria-label={ariaLabel} className={className ?? "w-full"}>
          {/* WHY explicit children: Radix's SelectValue stays blank until its portaled items mount
              (first open), so the trigger showed a bare box — the active filter was invisible. */}
          <SelectValue>{options.find((o) => o.value === current)?.label}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value === "" ? ALL : o.value} value={o.value === "" ? ALL : o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  );
}
