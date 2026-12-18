"use client";

import { Suspense, use } from "react";

type PendingBadgeVariant = "sidebar" | "rail" | "mobile" | "tooltip-suffix";

type PendingCountBadgeProps = {
  countPromise: Promise<number>;
  variant: PendingBadgeVariant;
};

function PendingCountBadgeInner({ countPromise, variant }: PendingCountBadgeProps) {
  const count = use(countPromise);
  if (count <= 0) return null;

  if (variant === "tooltip-suffix") {
    return <> ({count})</>;
  }

  if (variant === "rail") {
    return (
      <>
        <span
          aria-hidden="true"
          className="absolute top-1 right-1 rounded-[var(--radius-button)] bg-[var(--bg-muted)] px-1 py-0.5 text-[10px] leading-none font-semibold text-[var(--text-primary)] tabular-nums"
        >
          {count}
        </span>
        <span className="sr-only"> ({count} bekleyen)</span>
      </>
    );
  }

  if (variant === "mobile") {
    return (
      <span className="absolute -top-1.5 -right-3 rounded-[var(--radius-button)] bg-[var(--bg-muted)] px-1 py-0.5 text-[10px] leading-none font-semibold text-[var(--text-primary)] tabular-nums">
        {count}
      </span>
    );
  }

  // Prototype `.nav a>.cnt`: an amber dot on the icon while the sidebar is collapsed,
  // a pill at the end of the row once it opens (hover or keyboard focus).
  return (
    <span
      data-pending-badge="sidebar"
      className="absolute top-[3px] left-[26px] rounded-[var(--radius-button)] border-2 border-[var(--sidebar)] bg-[var(--accent-on-inverse)] px-[5px] text-[10px] leading-[15px] font-bold text-[var(--text-on-accent)] tabular-nums group-hover/side:static group-hover/side:ml-auto group-hover/side:border-0 group-hover/side:px-[7px] group-hover/side:py-px group-hover/side:text-[11px] group-hover/side:leading-[1.4] group-focus-within/side:static group-focus-within/side:ml-auto group-focus-within/side:border-0 group-focus-within/side:px-[7px] group-focus-within/side:py-px group-focus-within/side:text-[11px] group-focus-within/side:leading-[1.4]"
    >
      {count}
      <span className="sr-only"> bekleyen</span>
    </span>
  );
}

/** Streams the pending-evaluation badge inside its own Suspense boundary without blocking navigation or page content. */
export function PendingCountBadge({ countPromise, variant }: PendingCountBadgeProps) {
  return (
    <Suspense fallback={null}>
      <PendingCountBadgeInner countPromise={countPromise} variant={variant} />
    </Suspense>
  );
}
