import type * as React from "react";
import { cn } from "cn";

/**
 * Card with the prototype `.ch` header: title + small subtitle, optional action on the right.
 * One plain ground for every card (Efe, 23 Ara): no coloured or gradient cards; colour belongs to the content.
 */
export function SectionCard({
  title,
  description,
  action,
  className,
  children,
  as: Heading = "h3",
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
  as?: "h2" | "h3";
}) {
  return (
    <section
      data-slot="section-card"
      className={cn(
        "flex flex-col gap-[18px] rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-[22px] shadow-[var(--shadow-card)]",
        // The table keeps its first column in place on phones with an opaque background: the card's, not the page's.
        "[&_[data-slot=table-body]_tr:not(:hover,[data-selected])]:[--table-row-bg:var(--bg-surface)]",
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <Heading className="text-h3">{title}</Heading>
          {description ? <p className="text-sm text-[var(--text-secondary)]">{description}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
