// Legend under the "Dönem özeti" timeline (038 EK 3, item 4): which node
// colour means which status. Closed = success ring, open = accent ring,
// draft = gray empty ring. Colours are tokens only.

import { cn } from "cn";

export type OverviewLegendTone = "done" | "open" | "draft";

/** Ring classes of a timeline node; the timeline cards can use the same ones. */
export const OVERVIEW_NODE_RING_CLASSES: Record<OverviewLegendTone, string> = {
  done: "border-[var(--status-success-fg)]",
  open: "border-[var(--accent-default)]",
  draft: "border-[var(--border-strong)]",
};

export const OVERVIEW_LEGEND_ITEMS: readonly { tone: OverviewLegendTone; label: string }[] = [
  { tone: "done", label: "Kapandı" },
  { tone: "open", label: "Açık" },
  { tone: "draft", label: "Taslak" },
];

/** Empty ring of the given tone (decorative; the status is also written as text). */
export function OverviewNodeRing({ tone, className }: { tone: OverviewLegendTone; className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-tone={tone}
      className={cn(
        "inline-block size-3 shrink-0 rounded-full border-2 bg-transparent",
        OVERVIEW_NODE_RING_CLASSES[tone],
        className,
      )}
    />
  );
}

export function PeriodOverviewLegend({ className }: { className?: string }) {
  return (
    <ul
      aria-label="Durum renkleri"
      className={cn("flex flex-wrap items-center gap-5 text-sm text-[var(--text-secondary)]", className)}
    >
      {OVERVIEW_LEGEND_ITEMS.map((item) => (
        <li key={item.tone} className="inline-flex items-center gap-2">
          <OverviewNodeRing tone={item.tone} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}
