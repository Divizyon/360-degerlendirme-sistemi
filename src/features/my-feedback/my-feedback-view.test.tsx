import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MY_FEEDBACK_MESSAGES, type MyFeedbackPageData } from "./load-my-feedback";
import { MyFeedbackView } from "./my-feedback-view";

const fullData: MyFeedbackPageData = {
  periods: [
    { id: "p2", label: "Sprint 2 · Squad Alfa" },
    { id: "p1", label: "Sprint 1 · Squad Alfa" },
  ],
  selectedPeriod: { id: "p2", label: "Sprint 2 · Squad Alfa" },
  hasFeedback: true,
  overallScore: 4.25,
  competencies: [
    { competencyId: "c1", name: "Geri bildirim", score: 4.5 },
    { competencyId: "c2", name: "İletişim", score: null },
  ],
  comments: ["Çok destekleyiciydi.", "Toplantılar verimli geçiyor."],
};

describe("MyFeedbackView", () => {
  it("dönem çiplerini, genel puanı, yetkinlik tablosunu, düz yorum listesini ve anonimlik notunu gösterir", () => {
    const html = renderToStaticMarkup(<MyFeedbackView data={fullData} />);

    expect(html).toContain("Sprint 2 · Squad Alfa");
    expect(html).toContain("Genel puan (1–5)");
    expect(html).toContain("4,3");
    expect(html).toContain("Geri bildirim");
    expect(html).toContain("4,5");
    expect(html).toContain("İletişim");
    // Puansız yetkinlik sıfır yerine "—" ile gösterilir.
    expect(html).toContain("—");
    expect(html).not.toMatch(/>0,0</);
    expect(html).toContain(MY_FEEDBACK_MESSAGES.anonymityNote);

    // Dönem seçimi çiplerle (?donem=).
    expect(html).toMatch(
      /<button type="submit"[^>]*aria-pressed="true"[^>]*value="p2" name="donem">Sprint 2 · Squad Alfa<\/button>/,
    );
    expect(html).toMatch(
      /<button type="submit"[^>]*aria-pressed="false"[^>]*value="p1" name="donem">Sprint 1 · Squad Alfa<\/button>/,
    );

    // Yorum sırası korunur, tarih elemanı yoktur.
    const firstIdx = html.indexOf("Çok destekleyiciydi.");
    const secondIdx = html.indexOf("Toplantılar verimli geçiyor.");
    expect(firstIdx).toBeGreaterThan(-1);
    expect(secondIdx).toBeGreaterThan(firstIdx);
    expect(html).not.toContain("<time");

    // Eşik / yetersiz kişi uyarısı yoktur (#59).
    expect(html.toLocaleLowerCase("tr")).not.toContain("yeterli");
    expect(html).not.toContain("3'ten az");
  });

  it("dönemde geri bildirim yoksa boş durum mesajını ve dönem çiplerini gösterir", () => {
    const html = renderToStaticMarkup(
      <MyFeedbackView
        data={{
          periods: [{ id: "p2", label: "Sprint 2 · Squad Alfa" }],
          selectedPeriod: { id: "p2", label: "Sprint 2 · Squad Alfa" },
          hasFeedback: false,
          overallScore: null,
          competencies: [],
          comments: [],
        }}
      />,
    );

    expect(html).toContain(MY_FEEDBACK_MESSAGES.noFeedback);
    expect(html).toContain(MY_FEEDBACK_MESSAGES.anonymityNote);
    expect(html).toContain("Sprint 2 · Squad Alfa");
    expect(html.toLocaleLowerCase("tr")).not.toContain("yeterli");
  });

  it("hiç yayımlanmış dönem yoksa boş durum gösterir", () => {
    const html = renderToStaticMarkup(
      <MyFeedbackView
        data={{
          periods: [],
          selectedPeriod: null,
          hasFeedback: false,
          overallScore: null,
          competencies: [],
          comments: [],
        }}
      />,
    );

    expect(html).toContain(MY_FEEDBACK_MESSAGES.noFeedback);
    expect(html).toContain(MY_FEEDBACK_MESSAGES.anonymityNote);
  });

  it("yalnızca yorum varsa puanlarda — gösterir ve yorumları listeler", () => {
    const html = renderToStaticMarkup(
      <MyFeedbackView
        data={{
          periods: [{ id: "p2", label: "Sprint 2 · Squad Alfa" }],
          selectedPeriod: { id: "p2", label: "Sprint 2 · Squad Alfa" },
          hasFeedback: true,
          overallScore: null,
          competencies: [{ competencyId: "c1", name: "İletişim", score: null }],
          comments: ["Sadece yazılı yorum"],
        }}
      />,
    );

    expect(html.match(/—/g)).toHaveLength(2);
    expect(html).toContain("Sadece yazılı yorum");
  });
});
