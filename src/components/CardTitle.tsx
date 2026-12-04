import type { Icon } from "@solar-icons/react/lib/types";
/** A card or panel title with its icon. The icon is decoration only (muted, one stroke weight) and hidden from assistive tech. */
export default function CardTitle({
  id,
  icon: Icon,
  as: Tag = "h3",
  className = "text-sm",
  children,
}: {
  id?: string;
  icon: Icon;
  as?: "h1" | "h2" | "h3";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Tag id={id} className={`flex items-center gap-2 font-bold text-fg ${className}`}>
      <Icon className="size-4 shrink-0 text-muted" aria-hidden="true" />
      {children}
    </Tag>
  );
}
