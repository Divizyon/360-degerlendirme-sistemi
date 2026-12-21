import Link from "next/link";

import { SEGMENTED_RAIL_CLASS, segmentedButtonClass } from "@/lib/ui-kit/segmented";

export type CompletionViewMode = "sprint" | "bagimsiz";

export function parseCompletionViewMode(raw?: string | string[]): CompletionViewMode {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === "bagimsiz" ? "bagimsiz" : "sprint";
}

export function CompletionViewTabs({
  activeView,
  selectedIterationId,
}: {
  activeView: CompletionViewMode;
  selectedIterationId?: string | null;
}) {
  const encodedIteration = selectedIterationId
    ? encodeURIComponent(selectedIterationId)
    : null;
  const sprintHref = encodedIteration
    ? `/ilerleme?donem=${encodedIteration}`
    : "/ilerleme";
  const standaloneHref = encodedIteration
    ? `/ilerleme?gorunum=bagimsiz&donem=${encodedIteration}`
    : "/ilerleme?gorunum=bagimsiz";

  return (
    <nav aria-label="Takip görünümü" className={SEGMENTED_RAIL_CLASS}>
      <Link
        href={sprintHref}
        scroll={false}
        aria-current={activeView === "sprint" ? "page" : undefined}
        className={segmentedButtonClass(activeView === "sprint")}
      >
        Sprint bazlı
      </Link>
      <Link
        href={standaloneHref}
        scroll={false}
        aria-current={activeView === "bagimsiz" ? "page" : undefined}
        className={segmentedButtonClass(activeView === "bagimsiz")}
      >
        Sprintten bağımsız
      </Link>
    </nav>
  );
}
