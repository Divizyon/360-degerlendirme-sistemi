"use client";

// Efe (23 Ara): shared drop-down filter / view menu (sprint page Squad / Tür / Envanter, question bank
// "Soru türü"). Same look as the shared period selects (PeriodSelect: label on the left, trigger with
// the choice, list with a check mark), built on the same @base-ui Select; a choice other than the first
// ("all") is highlighted. `navigation`: "address" only rewrites the address (history.replaceState: the
// page already holds everything, e.g. the sprint sections); "page" goes to the choice's page with the
// router (e.g. another route). Keyboard: arrows, Enter, Esc (Select's own). The list scrolls when long
// and stays inside the screen. Without the script the same links are listed.
import { Select } from "@base-ui/react/select";
import { Check, ChevronsUpDown } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useId, useTransition } from "react";
import { cn } from "cn";

/** No app router (e.g. a server render test): a page choice falls back to a full page load. */
function useOptionalRouter() {
  try {
    return useRouter();
  } catch {
    return null;
  }
}

export type FilterSelectOption = {
  value: string;
  label: string;
  /** Second line, e.g. "3 değerlendirme". */
  description?: string | null;
  href: string;
};

export function FilterSelect({
  label,
  options,
  selectedValue,
  navigation = "address",
  onSelect,
}: {
  /** Visible label, e.g. "Squad". */
  label: string;
  /** The first option is the default / "all" choice (e.g. "Tüm squadlar"). */
  options: readonly FilterSelectOption[];
  selectedValue: string;
  navigation?: "address" | "page";
  /** An in-page choice (no address change): called instead of navigating. No no-script links then; `href` is unused. */
  onSelect?: (value: string) => void;
}) {
  const labelId = useId();
  const router = useOptionalRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const selected = options.find((option) => option.value === selectedValue) ?? options[0] ?? null;
  // Efe (23 Ara): a choice other than "all" is highlighted, so a filtered page is seen at a glance.
  const active = selected !== null && selected.value !== options[0]?.value;

  return (
    <div role="group" aria-labelledby={labelId} className="flex min-w-0 flex-wrap items-center gap-2">
      <span id={labelId} className="text-sm font-semibold text-[var(--text-secondary)]">
        {label}
      </span>
      <Select.Root
        value={selected?.value ?? null}
        items={options.map((option) => ({ value: option.value, label: option.label }))}
        onValueChange={(value) => {
          const next = options.find((option) => option.value === value);
          if (!next || next.value === selected?.value) return;
          if (onSelect) {
            onSelect(next.value);
            return;
          }
          if (navigation === "address") {
            window.history.replaceState(null, "", next.href);
            return;
          }
          const href = next.href.startsWith("?") ? `${pathname ?? ""}${next.href}` : next.href;
          if (!router) {
            window.location.assign(href);
            return;
          }
          startTransition(() => router.push(href, { scroll: false }));
        }}
      >
        <Select.Trigger
          aria-labelledby={labelId}
          data-filter-trigger=""
          data-active={active ? "true" : undefined}
          aria-busy={pending || undefined}
          className={cn(
            "inline-flex min-h-11 max-w-full min-w-48 cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-field)] border px-3 py-1.5 text-left text-sm shadow-[var(--shadow-rest)] transition-colors sm:min-h-10",
            "hover:bg-[var(--accent-subtle)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]",
            active
              ? "border-[var(--accent-default)] bg-[var(--accent-subtle)]"
              : "border-[var(--border-default)] bg-[var(--bg-surface)]",
            pending && "opacity-70",
          )}
        >
          <span className={cn("truncate font-semibold", active ? "text-[var(--accent-text)]" : "text-[var(--text-primary)]")}>
            {selected?.label}
          </span>
          <Select.Icon className="shrink-0 text-[var(--text-secondary)]">
            <ChevronsUpDown className="size-4" aria-hidden="true" />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner sideOffset={6} alignItemWithTrigger={false} collisionPadding={16} className="z-50 outline-none">
            <Select.Popup className="max-h-[min(22rem,var(--available-height))] max-w-[calc(100vw-2rem)] min-w-[var(--anchor-width)] overflow-y-auto rounded-[var(--radius-card)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-1 text-[var(--text-primary)] shadow-xl">
              <Select.List>
                {options.map((option) => (
                  <Select.Item
                    key={option.value}
                    value={option.value}
                    className={cn(
                      "flex cursor-pointer items-start gap-2 rounded-[var(--radius-field)] px-2.5 py-2 text-sm outline-none select-none",
                      "data-[highlighted]:bg-[var(--accent-subtle)] data-[selected]:font-semibold",
                    )}
                  >
                    <Select.ItemIndicator className="mt-0.5 size-4 shrink-0 text-[var(--accent-default)]" keepMounted={false}>
                      <Check className="size-4" aria-hidden="true" />
                    </Select.ItemIndicator>
                    <span className={cn("flex min-w-0 flex-col leading-tight", option.value !== selected?.value && "pl-6")}>
                      <Select.ItemText>{option.label}</Select.ItemText>
                      {option.description ? (
                        <small className="text-xs font-normal text-[var(--text-secondary)] tabular-nums">
                          {option.description}
                        </small>
                      ) : null}
                    </span>
                  </Select.Item>
                ))}
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
      {/* An in-page choice (onSelect) has nothing to link to without scripts. */}
      {!onSelect && (
        <noscript>
          <ul className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
            {options.map((option) => (
              <li key={option.value}>
                <a
                  href={option.href}
                  aria-current={option.value === selected?.value ? "true" : undefined}
                  className="underline"
                >
                  {option.label}
                </a>
              </li>
            ))}
          </ul>
        </noscript>
      )}
    </div>
  );
}
