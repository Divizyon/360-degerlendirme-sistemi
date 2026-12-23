// Değerlendirme takibi's top (Efe 23 Ara, like Sonuçlar deaffb9): "Sprint bazlı" | "Sprintten bağımsız" as
// browser tabs (BrowserTabs) at the top; the panel they open into is one toolbar row (the view's Dönem /
// Sprint selects on the left, its actions on the right), passed as children. Addresses unchanged.
import type { ReactNode } from "react";

import { BrowserTabs } from "@/components/ui-kit/browser-tabs";
import { cn } from "@/lib/utils";

export type CompletionViewMode = "sprint" | "bagimsiz";

export function parseCompletionViewMode(raw?: string | string[]): CompletionViewMode {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === "bagimsiz" ? "bagimsiz" : "sprint";
}

/** Same as Sonuçlar: on phones the labels share a width and the selects fill the row; one row on wide screens. */
export const COMPLETION_SELECT_CLASS =
  "w-full sm:w-auto [&>span]:w-14 sm:[&>span]:w-auto [&_button]:min-w-0 [&_button]:flex-1 sm:[&_button]:min-w-40 sm:[&_button]:max-w-60 sm:[&_button]:flex-none";

export function CompletionViewTabs({
  activeView,
  selectedIterationId,
  children,
  actions,
}: {
  activeView: CompletionViewMode;
  selectedIterationId?: string | null;
  /** The toolbar's selects (Dönem, Sprint). */
  children?: ReactNode;
  /** On the toolbar's right (e.g. Hepsine hatırlat). */
  actions?: ReactNode;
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
  const empty = !children && !actions;

  return (
    <div data-print-hidden>
      <BrowserTabs
        label="Takip görünümü"
        current={activeView}
        tabs={[
          { key: "sprint", label: "Sprint Bazlı", href: sprintHref },
          { key: "bagimsiz", label: "Sprintten Bağımsız", href: standaloneHref },
        ]}
        className={cn("[&>[data-browser-tab-panel]]:p-3", empty && "[&>[data-browser-tab-panel]]:hidden")}
      >
        <div data-completion-toolbar="" className="flex flex-wrap items-center gap-3">
          {children}
          {actions && <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      </BrowserTabs>
    </div>
  );
}
