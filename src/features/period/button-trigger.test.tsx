import { renderToStaticMarkup } from "react-dom/server";
import { CalendarPlus, Lock } from "lucide-react";
import { describe, expect, it, vi } from "vitest";

// Server actions are not called while rendering; the module only needs to load.
vi.mock("./actions", () => ({
  closePeriodAction: vi.fn(),
  extendPeriodAction: vi.fn(),
  getCloseSummaryAction: vi.fn(),
}));

import { ClosePeriodButton } from "./close-period-button";
import { ExtendPeriodButton } from "./extend-period-button";

const extendProps = {
  periodId: "p1",
  periodName: "Sprint 3 · Mobil dönemi",
  periodNameGenitive: "Sprint 3 · Mobil döneminin",
  currentEndsAt: "2026-12-05T14:00:00Z",
  originalEndsAt: "2026-12-05T14:00:00Z",
};

describe("action button triggers (032 EK 1)", () => {
  it("keeps the usual text and look without a trigger", () => {
    const extend = renderToStaticMarkup(<ExtendPeriodButton {...extendProps} />);
    expect(extend).toContain("Süreyi uzat");
    const close = renderToStaticMarkup(
      <ClosePeriodButton periodId="p1" periodNameAccusative="Sprint 3 · Mobil dönemini" isClosable source="system" />,
    );
    expect(close).toContain("Dönemi kapat");
    expect(close).toContain('aria-label="Sprint 3 · Mobil dönemini kapat"');
  });

  it("shows the given text, icon and variant", () => {
    const close = renderToStaticMarkup(
      <ClosePeriodButton
        periodId="p1"
        periodNameAccusative="Sprint 3 · Mobil dönemini"
        isClosable
        source="system"
        trigger={{ label: "Doldurmayı kapat", icon: <Lock aria-hidden="true" />, variant: "secondary" }}
      />,
    );
    expect(close).toContain("Doldurmayı kapat");
    expect(close).toContain("lucide-lock");
    expect(close).toContain("bg-[var(--bg-inverse)]");
    // The visible text is the accessible name, so no differing aria-label.
    expect(close).not.toContain("dönemini kapat");

    const extend = renderToStaticMarkup(
      <ExtendPeriodButton
        {...extendProps}
        trigger={{ label: "Süreyi uzat", icon: <CalendarPlus aria-hidden="true" />, variant: "outline" }}
      />,
    );
    expect(extend).toContain("lucide-calendar-plus");
  });
});
