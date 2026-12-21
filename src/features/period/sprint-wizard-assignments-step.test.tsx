import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { EVALUATION_TYPES } from "./evaluation-types";
import type { SprintWizardSprint } from "./sprint-wizard-assignments";
import {
  SprintWizardAssignmentsStep,
  type SprintWizardAssignmentsStepProps,
} from "./sprint-wizard-assignments-step";

// Text between tags (collected, not stripped: no sanitizer-like replace; CodeQL
// js/incomplete-multi-character-sanitization). Same result for markup that starts and ends with a tag.
function textOf(markup: string): string {
  return Array.from(markup.matchAll(/>([^<]*)</g), (match) => match[1]).join("");
}

const ALL_TYPES = EVALUATION_TYPES.map((type) => type.key);

const SPRINTS: SprintWizardSprint[] = [
  { id: 9, name: "Divizyon Günlüğü", participantCount: 13, leadCount: 2, mentorCount: 2 },
  { id: 10, name: "360° Değerlendirme", participantCount: 10, leadCount: 1, mentorCount: 1 },
];

function props(overrides: Partial<SprintWizardAssignmentsStepProps> = {}): SprintWizardAssignmentsStepProps {
  return { sprints: SPRINTS, types: ALL_TYPES, peerCount: 4, onPeerCountChange: () => {}, ...overrides };
}

const render = (overrides?: Partial<SprintWizardAssignmentsStepProps>) =>
  renderToStaticMarkup(<SprintWizardAssignmentsStep {...props(overrides)} />);

// The step has no hooks, so its element tree can be walked to reach the buttons.
type ButtonProps = { "aria-pressed"?: boolean; onClick?: () => void; children?: ReactNode };
function findButtons(node: ReactNode): ReactElement<ButtonProps>[] {
  if (Array.isArray(node)) return node.flatMap(findButtons);
  if (!isValidElement<{ children?: ReactNode }>(node)) return [];
  const own = node.type === "button" ? [node as ReactElement<ButtonProps>] : [];
  return [...own, ...findButtons(node.props.children)];
}

describe("SprintWizardAssignmentsStep", () => {
  it("shows the title, description and one rule row per type", () => {
    const html = render();
    expect(html).toMatch(/<h2[^>]*>Atamalar<\/h2>/);
    expect(html).toContain("Atamalar ekip üyeliğinden oluşur. Kişi bazında değişikliği taslakta yaparsın.");
    expect(html.match(/data-slot="assignment-rule"/g)).toHaveLength(6);
    expect(html.match(/Her katılımcı bir kez/g)).toHaveLength(2);
    expect(html).toContain("Kişi başına ekip arkadaşı");
    expect(html).toContain("Tech Lead ile ekip üyeleri, iki yönlü");
    expect(html).toContain("Teknik liderlik ile herkes, iki yönlü");
    expect(html).toContain("Sprint mentoru ile herkes, iki yönlü");
    // No Back / Continue row: the wizard renders it.
    expect(html).not.toContain("Devam et");
  });

  it("shows the 2 | 3 | 4 segment with the selected count pressed", () => {
    const html = render({ peerCount: 3 });
    expect(html).toContain('role="group" aria-label="Kişi başına ekip arkadaşı sayısı"');
    const buttons = html.match(/<button[^>]*>\d<\/button>/g) ?? [];
    expect(buttons.map((button) => textOf(button))).toEqual(["2", "3", "4"]);
    expect(buttons[1]).toContain('aria-pressed="true"');
    expect(buttons[0]).toContain('aria-pressed="false"');
  });

  it("calls onPeerCountChange with the clicked count", () => {
    const onPeerCountChange = vi.fn();
    const buttons = findButtons(SprintWizardAssignmentsStep(props({ onPeerCountChange })));
    expect(buttons).toHaveLength(3);
    buttons[0].props.onClick?.();
    expect(onPeerCountChange).toHaveBeenCalledWith(2);
  });

  it("shows the summary table: one row per sprint, selected type columns, total", () => {
    const html = render({ types: ["self", "teammate", "mentor"], peerCount: 2 });
    const headers = (html.match(/<th[^>]*scope="col"[^>]*>[^<]*<\/th>/g) ?? []).map((cell) =>
      textOf(cell),
    );
    expect(headers).toEqual(["Sprint", "Öz", "Akran", "Mentor", "Toplam"]);

    const rows = (html.match(/<tbody[^>]*>.*<\/tbody>/)?.[0].match(/<tr[^>]*>.*?<\/tr>/g) ?? []).map((row) =>
      (row.match(/<t[hd][^>]*>[^<]*<\/t[hd]>/g) ?? []).map((cell) => textOf(cell)),
    );
    // Divizyon Günlüğü: 13 + 13×2 + 2×13×2 = 91; 360°: 10 + 10×2 + 2×10×1 = 50.
    expect(rows).toEqual([
      ["Divizyon Günlüğü", "13", "26", "52", "91"],
      ["360° Değerlendirme", "10", "20", "20", "50"],
    ]);
    expect(html).toMatch(/<th[^>]*font-semibold[^>]*scope="row"[^>]*>Divizyon Günlüğü<\/th>/);
  });

  it("shows only the selected types, without the peer segment when peer is off", () => {
    const html = render({ types: ["lead"] });
    expect(html.match(/data-slot="assignment-rule"/g)).toHaveLength(1);
    expect(html).not.toContain("<button");
  });

  it("shows no rows or table without types", () => {
    const html = render({ types: [] });
    expect(html).not.toContain("assignment-rule");
    expect(html).not.toContain("<table");
  });
});
