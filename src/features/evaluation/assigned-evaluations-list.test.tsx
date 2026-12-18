import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/degerlendirmelerim",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import { RELATION_SHORT_LABELS, TASK_LIST_DESCRIPTIONS } from "./assigned-evaluations-groups";
import { AssignedEvaluationsList } from "./assigned-evaluations-list";

const empty = { completedCount: 0, totalCount: 0, items: [] };

describe("AssignedEvaluationsList audience", () => {
  it("uses the participant text by default", () => {
    const html = renderToStaticMarkup(<AssignedEvaluationsList summary={empty} serverNow="2026-12-19T12:00:00Z" />);
    expect(html).toContain(TASK_LIST_DESCRIPTIONS.participant);
  });

  it("uses the mentor text for a mentor (prototype mdeg)", () => {
    const html = renderToStaticMarkup(
      <AssignedEvaluationsList summary={empty} serverNow="2026-12-19T12:00:00Z" audience="mentor" />,
    );
    expect(html).toContain("Mentor değerlendirmesi üyeye adınla gösterilir.");
    expect(html).not.toContain("anonimdir");
  });

  it("labels the mentor relation like the prototype", () => {
    expect(RELATION_SHORT_LABELS.mentor).toBe("Mentor → üye");
    expect(RELATION_SHORT_LABELS.member_to_mentor).toBe("Üye → mentor");
  });
});
