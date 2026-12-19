"use client";

// Efe rev22: "Menü ayarları". Whether the desktop side menu opens on hover/focus.
// Device preference (localStorage, like the theme); applied at once, no save button.
import { SectionCard } from "@/features/ui-kit/section-card";
import { setSidebarAutoOpen, useSidebarAutoOpen } from "@/lib/sidebar-preference";

import { Switch } from "./preference-switch";

const ID = "menu-auto-open";

export function MenuSettings() {
  const autoOpen = useSidebarAutoOpen();

  return (
    <SectionCard
      as="h2"
      title="Menü ayarları"
      description="Bu ayar bu cihazda saklanır ve hemen uygulanır."
    >
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p id={`${ID}-label`} className="text-sm font-semibold text-[var(--text-primary)]">
            Yan menüyü fareyle üzerine gelince otomatik aç
          </p>
          <p id={`${ID}-desc`} className="text-sm text-[var(--text-secondary)]">
            Kapalıyken menü yalnız menü düğmesiyle açılır.
          </p>
        </div>
        <Switch
          id={ID}
          checked={autoOpen}
          onChange={(next) => setSidebarAutoOpen(next)}
          labelledBy={`${ID}-label`}
          describedBy={`${ID}-desc`}
        />
      </div>
    </SectionCard>
  );
}
