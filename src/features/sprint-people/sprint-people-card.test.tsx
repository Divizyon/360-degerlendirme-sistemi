import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SprintPeopleCard } from "./sprint-people-card";

describe("SprintPeopleCard", () => {
  it("görev sütunu ve eksik göreve göre sıralama yok (Efe, 22 Ara); puan ve seviye var", () => {
    const html = renderToStaticMarkup(
      <SprintPeopleCard
        people={[
          {
            participantId: "a",
            name: "Ayşe Kurt",
            teamNames: ["Çınar"],
            score: 3.5,
            levelLabel: "Usta",
            levelRank: { rank: 2, total: 2 },
          },
        ]}
        sprintId={122}
        sprintName="Sprint 1"
        teamId={1}
      />,
    );
    expect(html).toContain("Ayşe Kurt");
    expect(html).toContain("Genel puan (1–5)");
    expect(html).toContain("Usta");
    expect(html).toContain("Puana göre");
    expect(html).not.toContain("Görevleri");
    expect(html).not.toContain("Eksik göreve göre");
    expect(html).toContain("sprint=122");
  });
});
