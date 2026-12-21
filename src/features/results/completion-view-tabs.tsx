import Link from "next/link";

import { SEGMENTED_RAIL_CLASS, segmentedButtonClass } from "@/lib/ui-kit/segmented";

export type CompletionViewMode = "sprint" | "bagimsiz";

export function parseCompletionViewMode(raw?: string | string[]): CompletionViewMode {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === "bagimsiz" ? "bagimsiz" : "sprint";
}

export function CompletionViewTabs({ activeView }: { activeView: CompletionViewMode }) {
  return (
    <nav aria-label="Takip görünümü" className={SEGMENTED_RAIL_CLASS}>
      <Link
        href="/ilerleme"
        scroll={false}
        aria-current={activeView === "sprint" ? "page" : undefined}
        className={segmentedButtonClass(activeView === "sprint")}
      >
        Sprint bazlı
      </Link>
      <Link
        href="/ilerleme?gorunum=bagimsiz"
        scroll={false}
        aria-current={activeView === "bagimsiz" ? "page" : undefined}
        className={segmentedButtonClass(activeView === "bagimsiz")}
      >
        Sprintten bağımsız
      </Link>
    </nav>
  );
}
