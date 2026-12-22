// "Değerlendirme soruları | Envanter soruları" tabs of the question bank (links, so the tab is in the address).
import { ClipboardList, ListChecks } from "lucide-react";
import Link from "next/link";

import { cn } from "cn";

import { BANK_SECTION_LABELS, type BankSection, bankSectionHref } from "./bank-sections";

const TABS: { key: BankSection; icon: typeof ListChecks }[] = [
  { key: "normal", icon: ListChecks },
  { key: "inventory", icon: ClipboardList },
];

export function BankSectionTabs({ current }: { current: BankSection }) {
  return (
    <nav aria-label="Soru türleri" className="border-b border-[var(--border-default)]">
      <ul className="flex flex-wrap gap-x-6">
        {TABS.map(({ key, icon: Icon }) => {
          const active = key === current;
          return (
            <li key={key}>
              <Link
                href={bankSectionHref(key)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex min-h-11 items-center gap-2 border-b-2 text-sm font-semibold transition-colors",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]",
                  active
                    ? "border-[var(--text-primary)] text-[var(--text-primary)]"
                    : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                )}
              >
                <Icon aria-hidden="true" className="size-4" />
                {BANK_SECTION_LABELS[key]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
