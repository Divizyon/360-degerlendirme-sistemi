import { renderToStaticMarkup } from "react-dom/server";
import { Bell } from "lucide-react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
// The action is not called while rendering; the module only needs to load.
vi.mock("./actions", () => ({ sendBulkRemindersAction: vi.fn() }));

import { SendBulkReminderButton } from "./send-bulk-reminder-button";

describe("SendBulkReminderButton trigger", () => {
  it("keeps the usual text without a trigger", () => {
    expect(renderToStaticMarkup(<SendBulkReminderButton periodId="p1" />)).toContain("Hepsine hatırlat");
  });

  it("shows the given text, icon, variant and size (period page prototype)", () => {
    const html = renderToStaticMarkup(
      <SendBulkReminderButton
        periodId="p1"
        label="Eksiklere hatırlat"
            trigger={{ icon: <Bell aria-hidden="true" />, variant: "outline", size: "sm" }}
      />,
    );
    expect(html).toContain("Eksiklere hatırlat");
    expect(html).toContain("lucide-bell");
    expect(html).toContain("border-[var(--border-card)]");
    expect(html).toContain("h-9");
    expect(html).not.toContain(">Hepsine hatırlat<");
  });
});
