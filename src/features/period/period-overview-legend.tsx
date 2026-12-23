// Legend under the "Dönem özeti" timeline (038 EK 3, item 4) and the timeline's status nodes.
// Efe (23 Ara): the three statuses no longer look alike (all were empty rings):
// - Kapandı: a filled success circle with a check.
// - Açık: a filled accent circle with a dot in the middle and a soft pulse around it (no pulse
//   with reduced motion; a still halo stays).
// - Taslak: a dashed neutral circle with a small pencil, faded.
// Colours are existing tokens only; lucide icons (no new package).
import { Check, PencilLine } from "lucide-react";
import { cn } from "cn";

export type OverviewLegendTone = "done" | "open" | "draft";

/** Look of each status node; the legend and the timeline use the same. */
export const OVERVIEW_NODE_CLASSES: Record<OverviewLegendTone, string> = {
  done: "border-[var(--status-success-fg)] bg-[var(--status-success-fg)] text-[var(--bg-surface)]",
  open: "border-[var(--accent-default)] bg-[var(--accent-default)] ring-2 ring-[var(--accent-subtle)]",
  draft: "border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] opacity-80",
};

export const OVERVIEW_LEGEND_ITEMS: readonly { tone: OverviewLegendTone; label: string }[] = [
  { tone: "done", label: "Kapandı" },
  { tone: "open", label: "Açık" },
  { tone: "draft", label: "Taslak" },
];

const STATUS_LABEL: Record<OverviewLegendTone, string> = { done: "Kapandı", open: "Açık", draft: "Taslak" };

/**
 * Status node of the given tone. With `labelled` it says the status to screen readers
 * ("Durum: Açık"); in the legend the text sits next to it, so it stays decorative.
 */
export function OverviewNodeRing({
  tone,
  className,
  labelled = false,
}: {
  tone: OverviewLegendTone;
  className?: string;
  labelled?: boolean;
}) {
  return (
    <span
      {...(labelled ? { role: "img", "aria-label": `Durum: ${STATUS_LABEL[tone]}` } : { "aria-hidden": true })}
      data-tone={tone}
      className={cn(
        "relative inline-flex size-4 shrink-0 items-center justify-center rounded-full border-2 [&>svg]:size-[65%]",
        OVERVIEW_NODE_CLASSES[tone],
        className,
      )}
    >
      {tone === "done" && <Check aria-hidden="true" strokeWidth={3} />}
      {tone === "open" && (
        <>
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full bg-[var(--accent-default)] opacity-50 motion-safe:animate-ping motion-reduce:hidden"
          />
          <span aria-hidden="true" className="relative size-[35%] rounded-full bg-[var(--bg-surface)]" />
        </>
      )}
      {tone === "draft" && <PencilLine aria-hidden="true" strokeWidth={2.5} />}
    </span>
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
