import * as React from "react";
import { cn } from "cn";

type EmptyStateProps = React.ComponentProps<"div"> & {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  /** Heading level of the title; "h3" when it sits inside an h2 section. */
  titleAs?: "h2" | "h3";
};

function EmptyState({
  className,
  icon,
  title,
  description,
  action,
  titleAs: Heading = "h2",
  ...props
}: EmptyStateProps) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-[var(--radius-card)] border-[1.5px] border-dashed border-[var(--border-strong)] bg-[var(--bg-page)] px-6 py-10 text-center",
        className,
      )}
      {...props}
    >
      {icon ? (
        <div
          className="flex size-10 items-center justify-center text-[var(--text-secondary)]"
          aria-hidden="true"
        >
          {icon}
        </div>
      ) : null}
      <Heading className="font-heading text-h3 font-semibold text-[var(--text-primary)]">
        {title}
      </Heading>
      <p className="max-w-[65ch] text-base text-[var(--text-secondary)]">
        {description}
      </p>
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}

export { EmptyState };
export type { EmptyStateProps };
