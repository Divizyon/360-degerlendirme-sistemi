// Tabs of the period page ("Dönemi yönet"): links with `?sekme=`. Efe (23 Ara): browser-style tabs
// joined to the content panel (BrowserTabs). Server component.
import type { ReactNode } from "react";

import { BrowserTabs } from "@/components/ui-kit/browser-tabs";

import { detailTabHref, PERIOD_DETAIL_TABS, type PeriodDetailTab } from "./period-detail";

export function DetailTabs({
  basePath,
  current,
  label,
  children,
}: {
  basePath: string;
  current: PeriodDetailTab;
  /** Accessible name of the navigation, e.g. "Dönem bölümleri". */
  label: string;
  /** The chosen tab's content, inside the panel the tabs open into. */
  children: ReactNode;
}) {
  return (
    <BrowserTabs
      label={label}
      current={current}
      tabs={PERIOD_DETAIL_TABS.map((item) => ({ key: item.id, label: item.label, href: detailTabHref(basePath, item.id) }))}
    >
      {children}
    </BrowserTabs>
  );
}
