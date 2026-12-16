import { describe, expect, it } from "vitest";

import { RATER_TYPES } from "@/lib/rater-types";

import { ANONYMITY_NOTICES, ANONYMOUS_RATER_TYPES, anonymityNotice } from "./anonymity-notice";

describe("anonymityNotice", () => {
  it("has a notice for each of the six relations (AC1)", () => {
    for (const raterType of RATER_TYPES) {
      expect(anonymityNotice(raterType).trim().length).toBeGreaterThan(0);
    }
    expect(Object.keys(ANONYMITY_NOTICES).sort()).toEqual([...RATER_TYPES].sort());
  });

  it("uses the design-rules v4 §6 text for each relation", () => {
    expect(anonymityNotice("self")).toBe(
      "Bu öz değerlendirmedir, anonim değildir. Puanların sonuçlarında öz değerlendirme olarak görünür.",
    );
    expect(anonymityNotice("teammate")).toBe(
      "Yanıtların akranına anonim gösterilir. Akran sonuçları, en az 3 kişi değerlendirdiğinde görünür. Yetkili program ekibi kimliğini görebilir.",
    );
    expect(anonymityNotice("mentor")).toBe(
      "Bu değerlendirme anonim değildir. Katılımcı puanlarını ve yorumlarını adınla görür.",
    );
    expect(anonymityNotice("program_team")).toBe(
      "Bu değerlendirme anonim değildir. Katılımcı puanlarını ve yorumlarını adınla görür.",
    );
    expect(anonymityNotice("member_to_mentor")).toBe(
      "Yanıtların mentoruna anonim gösterilir. Sonuçlar dönem yayımlanınca görünür. Yetkili program ekibi kimliğini görebilir.",
    );
    expect(anonymityNotice("member_to_program_team")).toBe(
      "Yanıtların program ekibine anonim gösterilir. Sonuçlar dönem yayımlanınca görünür. Yetkili program ekibi kimliğini görebilir.",
    );
  });

  it("never presents a non-anonymous relation as anonymous (AC1b)", () => {
    for (const raterType of RATER_TYPES) {
      if (ANONYMOUS_RATER_TYPES.includes(raterType)) continue;
      const text = anonymityNotice(raterType);
      // "anonim" may only appear as "anonim değildir".
      expect(text.replaceAll("anonim değildir", "")).not.toMatch(/anonim/i);
      expect(text).toContain("anonim değildir");
    }
  });

  it("marks only teammate, member_to_mentor and member_to_program_team as anonymous", () => {
    expect([...ANONYMOUS_RATER_TYPES].sort()).toEqual(
      ["member_to_mentor", "member_to_program_team", "teammate"],
    );
    for (const raterType of ANONYMOUS_RATER_TYPES) {
      expect(anonymityNotice(raterType)).toContain("anonim gösterilir");
    }
  });

  it("mentions the 3-rater threshold only for teammate", () => {
    for (const raterType of RATER_TYPES) {
      const mentionsThreshold = anonymityNotice(raterType).includes("en az 3 kişi");
      expect(mentionsThreshold).toBe(raterType === "teammate");
    }
  });
});
