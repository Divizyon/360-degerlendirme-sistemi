import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("./actions", () => ({ deletePeriodAction: vi.fn() }));

import { DeletePeriodNavigateButton } from "./delete-period-navigate-button";
import { StrongDeleteConfirmation, type StrongDeleteConfirm } from "./strong-delete-confirmation";

const CONFIRM: StrongDeleteConfirm = { name: "Divizyon Günlüğü", impact: { assignmentCount: 200, answeredCount: 120 } };

describe("StrongDeleteConfirmation", () => {
  it("shows the warning with the counts and asks for the name", () => {
    const html = renderToStaticMarkup(
      <StrongDeleteConfirmation confirm={CONFIRM} typed="" onTypedChange={() => {}} inputId="c" />,
    );
    expect(html).toMatch(/role="alert"[^>]*>.*lucide-triangle-alert/);
    expect(html).toContain(
      "Bu dönem başlamış. Silinirse 200 atama ve 120 yanıtlı form kalıcı olarak gider; geri alınamaz.",
    );
    expect(html).toMatch(/<label for="c"[^>]*>Onaylamak için dönem adını yazın: <strong[^>]*>Divizyon Günlüğü<\/strong><\/label>/);
    expect(html).toMatch(/<input[^>]*id="c"[^>]*aria-describedby="c-warning"|<input[^>]*aria-describedby="c-warning"[^>]*id="c"/);
  });

  it("reports the typed text", () => {
    const onTypedChange = vi.fn();
    const tree = StrongDeleteConfirmation({ confirm: CONFIRM, typed: "", onTypedChange, inputId: "c" });
    const input = findById(tree, "c");
    input?.props.onChange?.({ target: { value: "Divizyon" } });
    expect(onTypedChange).toHaveBeenCalledWith("Divizyon");
  });
});

describe("DeletePeriodNavigateButton", () => {
  it("renders the 'Sil' trigger with the period in its accessible name (dialog closed)", () => {
    const html = renderToStaticMarkup(
      <DeletePeriodNavigateButton
        periodId="p1"
        periodName="Mobil dönemi"
        periodNameAccusative="Mobil dönemini"
        trigger={{ label: "Sil", variant: "outline" }}
        triggerClassName="min-h-11"
        afterDelete="refresh"
        strongConfirm={CONFIRM}
      />,
    );
    expect(html).toMatch(/<button[^>]*aria-label="Mobil dönemini sil"[^>]*>Sil<\/button>/);
    expect(html).toContain("min-h-11");
    // The dialog (and its warning) is not in the page until opened.
    expect(html).not.toContain("Kalıcı olarak sil");
  });
});

type InputProps = { id?: string; onChange?: (event: { target: { value: string } }) => void; children?: ReactNode };
function findById(node: ReactNode, id: string): ReactElement<InputProps> | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findById(child, id);
      if (found) return found;
    }
    return null;
  }
  if (!isValidElement<InputProps>(node)) return null;
  if (node.props.id === id) return node;
  return findById(node.props.children, id);
}
