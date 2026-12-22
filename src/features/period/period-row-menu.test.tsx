import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@base-ui/react/popover", () => ({
  Popover: {
    Root: ({ children }: { children: ReactNode }) => <div data-mock-popover="">{children}</div>,
    Trigger: ({ children, ...props }: React.ComponentProps<"button">) => <button {...props}>{children}</button>,
    Portal: ({ children }: { children: ReactNode }) => <>{children}</>,
    Positioner: ({ children }: { children: ReactNode }) => <div>{children}</div>,
    Popup: ({ children }: { children: ReactNode }) => <div data-mock-popup="">{children}</div>,
  },
}));
vi.mock("./close-period-button", () => ({
  ClosePeriodButton: (props: { periodId: string; open?: boolean; periodNameAccusative: string }) => (
    <div
      data-mock-close-dialog=""
      data-period-id={props.periodId}
      data-open={String(Boolean(props.open))}
      data-label={props.periodNameAccusative}
    />
  ),
}));
vi.mock("./delete-period-button", () => ({
  DeletePeriodButton: () => <div data-mock-delete-dialog="" />,
}));

import { closeDialogProps, PeriodRowMenu } from "./period-row-menu";

describe("PeriodRowMenu close period action", () => {
  it("keeps the close dialog's component after the close, so its result message is not lost", () => {
    const target = { periodId: "p1", periodNameAccusative: "Sprint 1 dönemini", source: "system" };
    expect(closeDialogProps(target, null)).toEqual({ ...target, isClosable: true });
    // Closed: the row has no closePeriod any more, the opened one stays (not closable again).
    expect(closeDialogProps(null, target)).toEqual({ ...target, isClosable: false });
    expect(closeDialogProps(null, null)).toBeNull();
  });

  it("places Dönemi kapat after links with a separator and before Sil, and keeps the close dialog outside the popup", () => {
    const html = renderToStaticMarkup(
      <PeriodRowMenu
        triggerLabel="Sprint 1 döneminin diğer işlemleri"
        links={[{ href: "/donemler/p1/puanlama", label: "Puanlama", ariaLabel: "Puanlama" }]}
        closePeriod={{
          periodId: "p1",
          periodNameAccusative: "Sprint 1 dönemini",
          source: "system",
        }}
        deletePeriod={{
          periodId: "p1",
          periodName: "Sprint 1 dönemi",
          periodNameAccusative: "Sprint 1 dönemini",
        }}
      />,
    );

    const popupStart = html.indexOf('data-mock-popup=""');
    const linkAt = html.indexOf("Puanlama");
    const hrAt = html.indexOf("<hr");
    const closeAt = html.indexOf("Dönemi kapat");
    const deleteAt = html.indexOf(">Sil</button>");
    const dialogAt = html.indexOf('data-mock-close-dialog=""');

    expect(popupStart).toBeGreaterThan(-1);
    expect(hrAt).toBeGreaterThan(linkAt);
    expect(closeAt).toBeGreaterThan(hrAt);
    expect(deleteAt).toBeGreaterThan(closeAt);
    expect(html).toContain('aria-label="Sprint 1 dönemini kapat"');
    expect(dialogAt).toBeGreaterThan(deleteAt);
    expect(html).toContain('data-period-id="p1"');
  });
});
