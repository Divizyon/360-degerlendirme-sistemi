import type * as React from "react";
import { cn } from "cn";

/**
 * Card with the prototype `.ch` header: title + small subtitle, optional action on the right.
 * `tone` gives the soft gradient cards (prototype "Güçlü yönler" / "Gelişim alanları").
 */
export function SectionCard({
  title,
  description,
  action,
  tone = "plain",
  className,
  children,
  as: Heading = "h3",
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  tone?: "plain" | "accent" | "success";
  className?: string;
  children?: React.ReactNode;
  as?: "h2" | "h3";
}) {
  return (
    <section
      data-slot="section-card"
      className={cn(
        "flex flex-col gap-[18px] rounded-[var(--radius-card)] border border-[var(--border-card)] p-[22px] shadow-[var(--shadow-card)]",
        // The table keeps its first column in place on phones with an opaque background: the card's, not the page's.
        "[&_[data-slot=table-body]_tr:not(:hover,[data-selected])]:[--table-row-bg:var(--bg-surface)]",
        tone === "plain" && "bg-[var(--bg-surface)]",
        tone === "accent" && "bg-[linear-gradient(150deg,var(--bg-surface),var(--accent-subtle))]",
        tone === "success" &&
          "bg-[linear-gradient(150deg,var(--bg-surface),color-mix(in_srgb,var(--status-success-fg)_8%,var(--bg-surface)))]",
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
