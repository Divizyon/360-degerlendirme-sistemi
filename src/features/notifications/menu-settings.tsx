"use client";

// Efe rev22: "Menü ayarları". Efe rev48: one choice for the desktop side menu. Always open
// (default since Efe, 22 Ara), open on hover (back since 23 Ara) or open with its button. Device preference
// (localStorage, like the theme); applied at once, no save button. Native radio
// buttons in a fieldset, so arrow keys and screen readers work as expected.
import { cn } from "@/lib/utils";
import { SectionCard } from "@/components/ui-kit/section-card";
import { type SidebarMode, setSidebarMode, useSidebarMode } from "@/lib/sidebar-preference";

const NAME = "menu-mode";

export const MENU_MODE_OPTIONS: readonly { mode: SidebarMode; label: string; description: string }[] = [
  {
    mode: "pinned",
    label: "Her zaman açık",
    description: "Menü geniş ekranda hep açık durur, içerik yanında yer alır. Dar ekranda düğmeyle açılır.",
  },
  {
    mode: "hover",
    label: "Fareyle aç",
    description: "Menü dar durur; fare ya da klavye odağı üstüne gelince açılır, ayrılınca kapanır.",
  },
  {
    mode: "button",
    label: "Menü düğmesiyle aç",
    description: "Menü yalnız menü düğmesiyle açılır ve kapanır.",
  },
];

export function MenuSettings() {
  const mode = useSidebarMode();

  return (
    <SectionCard
      as="h2"
      title="Menü ayarları"
      description="Bu ayar bu cihazda saklanır ve hemen uygulanır."
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold text-[var(--text-primary)]">Yan menü</legend>
        {MENU_MODE_OPTIONS.map((option) => {
          const id = `${NAME}-${option.mode}`;
          const checked = mode === option.mode;
          return (
            <label
              key={option.mode}
              htmlFor={id}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-[var(--radius-field)] border p-3 transition-colors",
                "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--accent-default)]",
                checked
                  ? "border-[var(--accent-default)] bg-[var(--accent-subtle)]"
                  : "border-[var(--border-default)] hover:bg-[var(--bg-muted)]",
              )}
            >
              <input
                id={id}
                type="radio"
                name={NAME}
                value={option.mode}
                checked={checked}
                onChange={() => setSidebarMode(option.mode)}
                aria-describedby={`${id}-desc`}
                className="mt-0.5 size-4 shrink-0 accent-[var(--accent-default)]"
              />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-[var(--text-primary)]">{option.label}</span>
                <span id={`${id}-desc`} className="block text-sm text-[var(--text-secondary)]">
                  {option.description}
                </span>
              </span>
            </label>
          );
        })}
      </fieldset>
    </SectionCard>
  );
}
