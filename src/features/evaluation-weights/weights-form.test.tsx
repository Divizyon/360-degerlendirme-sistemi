import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { savedFeedback, WeightsForm } from "./weights-form";

const onSave = async () => ({ ok: true as const, data: undefined });

describe("WeightsForm (Efe rev25)", () => {
  it("offers all six types, with no 'cannot be chosen' hints", () => {
    const html = renderToStaticMarkup(<WeightsForm editable onSave={onSave} />);
    for (const label of ["Öz değerlendirme", "Akran", "Mentor", "Başlangıç envanteri", "Bitiş envanteri", "Teknik değerlendirme"]) {
      expect(html).toContain(label);
    }
    expect(html).not.toContain("genel puana dahil edilmez");
    expect(html).not.toContain("sisteme girilemiyor");
  });

  it("says next to the save button that an open period's scores are recalculated", () => {
    const html = renderToStaticMarkup(<WeightsForm editable saveRecalculates onSave={onSave} />);
    expect(html).toContain("Kaydedince bu dönemin puanları yeniden hesaplanır.");
    expect(renderToStaticMarkup(<WeightsForm editable onSave={onSave} />)).not.toContain("yeniden hesaplanır");
  });

  it("is read-only with the publishing lock message after the results are published", () => {
    const html = renderToStaticMarkup(
      <WeightsForm editable={false} lockedMessage="Sonuçlar yayımlandı, ağırlıklar kilitli." onSave={onSave} />,
    );
    expect(html).toContain("Sonuçlar yayımlandı, ağırlıklar kilitli.");
    expect(html).toMatch(/<fieldset disabled=""/);
    expect(html).not.toContain(">Kaydet<");
  });
});

describe("savedFeedback (rev25b)", () => {
  it("tells what happened to the scores", () => {
    expect(savedFeedback("done")).toEqual({ type: "success", message: "Ağırlıklar kaydedildi; dönemin puanları yeniden hesaplandı." });
    expect(savedFeedback("none")).toEqual({ type: "success", message: "Ağırlıklar kaydedildi." });
    expect(savedFeedback("failed").type).toBe("error");
  });
});
