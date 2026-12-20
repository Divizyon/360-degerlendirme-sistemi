import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { SprintWizardSchedule } from "./sprint-wizard-schedule";
import { SprintWizardScheduleStep, type SprintWizardScheduleStepProps } from "./sprint-wizard-schedule-step";

const SCHEDULE: SprintWizardSchedule = {
  startsOn: "2026-12-23",
  endsOn: "2026-12-25",
  autoSend: true,
  sendReminders: false,
};

function props(overrides: Partial<SprintWizardScheduleStepProps> = {}): SprintWizardScheduleStepProps {
  return { schedule: SCHEDULE, onChange: () => {}, ...overrides };
}

const render = (overrides?: Partial<SprintWizardScheduleStepProps>) =>
  renderToStaticMarkup(<SprintWizardScheduleStep {...props(overrides)} />);

type FieldProps = {
  id?: string;
  onChange?: (event: { target: { value: string; checked: boolean } }) => void;
  children?: ReactNode;
};
function findById(node: ReactNode, id: string): ReactElement<FieldProps> | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findById(child, id);
      if (found) return found;
    }
    return null;
  }
  if (!isValidElement<FieldProps>(node)) return null;
  if (node.props.id === id) return node;
  return findById(node.props.children, id);
}

describe("SprintWizardScheduleStep", () => {
  it("shows the title, two labelled date fields and two option rows", () => {
    const html = render();
    expect(html).toMatch(/<h2[^>]*>Açılış ve bitiş tarihi<\/h2>/);
    expect(html).toMatch(/<label[^>]*for="sprint-wizard-starts-on"[^>]*>Açılış<\/label>/);
    expect(html).toMatch(/<label[^>]*for="sprint-wizard-ends-on"[^>]*>Bitiş<\/label>/);
    expect(html).toMatch(/<input[^>]*type="date"[^>]*value="2026-12-23"/);
    expect(html).toMatch(/id="sprint-wizard-ends-on"[^>]*min="2026-12-23"|min="2026-12-23"[^>]*id="sprint-wizard-ends-on"/);
    expect(html.match(/data-slot="schedule-option"/g)).toHaveLength(2);
    expect(html).toContain("Açılış gününde otomatik gönder");
    expect(html).toContain("Kapalıysa taslakta bekler, elle gönderirsin");
    expect(html).toContain("Hatırlatma gönder");
    expect(html).toContain("Açılışta ve son gün sabahı, yalnız eksiği olanlara");
    expect(html).not.toContain("Devam et");
  });

  it("marks the selected option row and checkbox", () => {
    const html = render();
    const rows = html.match(/<label[^>]*data-slot="schedule-option"[^>]*>/g) ?? [];
    expect(rows[0]).toContain('data-selected="true"');
    expect(rows[1]).not.toContain("data-selected");
    expect(html).toMatch(/<input[^>]*id="sprint-wizard-autoSend"[^>]*checked=""/);
    expect(html).not.toMatch(/<input[^>]*id="sprint-wizard-sendReminders"[^>]*checked=""/);
  });

  it("shows errors next to their field", () => {
    const html = render({ errors: { endsOn: "Bitiş, açılıştan sonra olmalıdır." } });
    expect(html).toMatch(/<input[^>]*aria-invalid="true"[^>]*aria-describedby="sprint-wizard-ends-on-error"/);
    expect(html).toMatch(/<p id="sprint-wizard-ends-on-error"[^>]*>Bitiş, açılıştan sonra olmalıdır.<\/p>/);
    expect(html).not.toContain("sprint-wizard-starts-on-error");
  });

  it("reports date and option changes as a new schedule", () => {
    const onChange = vi.fn();
    const tree = SprintWizardScheduleStep(props({ onChange }));
    findById(tree, "sprint-wizard-ends-on")?.props.onChange?.({ target: { value: "2026-12-26", checked: false } });
    expect(onChange).toHaveBeenLastCalledWith({ ...SCHEDULE, endsOn: "2026-12-26" });
    findById(tree, "sprint-wizard-sendReminders")?.props.onChange?.({ target: { value: "on", checked: true } });
    expect(onChange).toHaveBeenLastCalledWith({ ...SCHEDULE, sendReminders: true });
  });
});
