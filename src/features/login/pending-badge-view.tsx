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

  // Prototype `.nav a>.cnt`: an amber pill on the icon corner while collapsed,
  // cross-fading smoothly to the end-of-row pill once expanded (no position jump).
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1 left-[26px] rounded-[var(--radius-button)] border-2 border-[var(--sidebar)] bg-[var(--accent-on-inverse)] px-[5px] text-[10px] leading-[15px] font-bold text-[var(--text-on-accent)] tabular-nums transition-opacity duration-[220ms] ease-[cubic-bezier(0.2,0,0,1)] group-hover/side:opacity-0 group-focus-within/side:opacity-0 motion-reduce:transition-none"
      >
        {count}
      </span>
      <span
        data-pending-badge="sidebar"
        className="ml-auto shrink-0 rounded-[var(--radius-button)] bg-[var(--accent-on-inverse)] px-[7px] py-px text-[11px] leading-[1.4] font-bold text-[var(--text-on-accent)] tabular-nums opacity-0 transition-opacity duration-[220ms] ease-[cubic-bezier(0.2,0,0,1)] group-hover/side:opacity-100 group-focus-within/side:opacity-100 motion-reduce:transition-none"
      >
        {count}
        <span className="sr-only"> bekleyen</span>
      </span>
    </>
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
