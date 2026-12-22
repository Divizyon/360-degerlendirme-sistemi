import { describe, expect, it } from "vitest";

import {
  buildStandaloneCreateData,
  INITIAL_STANDALONE_STATE,
  type StandaloneState,
} from "./standalone-create";
import {
  anonymityTags,
  personInitials,
  personRelationRaterType,
  RELATION_CARD_TEXT,
  RELATION_OPTIONS,
  RELATION_ORDER,
  relationPatch,
  relationPreview,
  relationTaskCount,
  sentenceText,
} from "./standalone-relation-preview";

// Squad 1 (6 people): above the all-to-all limit, so 4 peers each.
// Squad 2 (3 people): everyone evaluates the other two.
const BIG = ["a1", "a2", "a3", "a4", "a5", "a6"];
const SMALL = ["b1", "b2", "b3"];
const NAMES: Record<string, [string, string]> = {
  a1: ["Ada", "Kaya"],
  a2: ["Bora", "Işık"],
  a3: ["Cem", "Ak"],
  a4: ["Deniz", "Er"],
  a5: ["Ece", "Su"],
  a6: ["Filiz", "Tan"],
  b1: ["İlker", "Öz"],
  b2: ["Jale", "Uç"],
  b3: ["Kaan", "Ay"],
  m1: ["Mehmet", "Mentor"],
};

const DATA = buildStandaloneCreateData({
  iteration: { id: 8, name: "Güz 2026 Dönemi" },
  sprintRows: [{ id: 9, name: "Sprint 1", startsOn: "2026-11-23", endsOn: "2026-12-04" }],
  sprintSquadIds: { 9: [1, 2] },
  squadRows: [
    { id: 1, name: "Alfa" },
    { id: 2, name: "Beta" },
  ],
  memberRows: [
    ...BIG.map((userId) => ({ squadId: 1, userId })),
    ...SMALL.map((userId) => ({ squadId: 2, userId })),
  ],
  mentorIds: ["m1"],
  userRows: Object.entries(NAMES).map(([id, [name, surname]]) => ({ id, name, surname })),
  inventoryCount: 53,
  typeCounts: {},
});

function state(patch: Partial<StandaloneState>): StandaloneState {
  return { ...INITIAL_STANDALONE_STATE, ...patch };
}

const BIG_SQUAD: Partial<StandaloneState> = { audienceMode: "squad", sprintIds: [9], squadIds: [1] };
const SMALL_SQUAD: Partial<StandaloneState> = { audienceMode: "squad", sprintIds: [9], squadIds: [2] };
const NOBODY: Partial<StandaloneState> = { audienceMode: "sprint", sprintIds: [] };

describe("relation options", () => {
  it("lists the four relations in order with the new titles and descriptions", () => {
    expect(RELATION_ORDER).toEqual(["self", "each_other", "person", "program"]);
    expect(RELATION_OPTIONS).toEqual({
      self: { title: "Öz değerlendirme", description: "Herkes kendini değerlendirir" },
      each_other: { title: "Akran değerlendirmesi", description: "Aynı squad'dan en fazla 4 kişi" },
      person: { title: "Belirli bir kişi", description: "Seçtiğin kişi hakkında yanıt toplanır" },
      program: { title: "Program ya da etkinlik", description: "Bir kişi değil, deneyim değerlendirilir" },
    });
    expect(RELATION_CARD_TEXT.title).toBe("Değerlendirme ilişkisi");
    expect(RELATION_CARD_TEXT.subtitle).toBe("Kim kimi değerlendirecek?");
  });

  it("changes only the relation (the chosen person stays)", () => {
    expect(relationPatch("program")).toEqual({ subject: "program" });
  });
});

describe("personInitials", () => {
  it("takes the first and last word, Turkish upper case", () => {
    expect(personInitials("Ayşe Nur Yılmaz")).toBe("AY");
    expect(personInitials("ilker")).toBe("İ");
    expect(personInitials("  ")).toBe("?");
  });
});

describe("relationPreview", () => {
  it("is empty until a relation is chosen", () => {
    expect(relationPreview(state(BIG_SQUAD), DATA)).toBeNull();
    expect(relationTaskCount(state(BIG_SQUAD), DATA)).toBe(0);
  });

  it("self: one task per person, the first chosen person evaluates themself", () => {
    const preview = relationPreview(state({ ...BIG_SQUAD, subject: "self" }), DATA)!;
    expect(sentenceText(preview.sentence)).toBe("Ada Kaya kendini değerlendirir. Herkes kendini değerlendirir.");
    expect(preview.from.people.map((p) => p.initials)).toEqual(["AK"]);
    expect(preview.to).toMatchObject({ label: "Kendisi", people: [{ id: "a1" }] });
    expect(preview.taskCount).toBe(6);
    expect(preview.tags).toEqual(["6 görev", "Anonim değil"]);
  });

  it("self with nobody chosen: general sentence, no made-up name", () => {
    const preview = relationPreview(state({ ...NOBODY, subject: "self" }), DATA)!;
    expect(sentenceText(preview.sentence)).toBe("Herkes kendini değerlendirir.");
    expect(preview.from.people).toEqual([]);
    expect(preview.tags).toEqual(["0 görev", "Anonim değil"]);
  });

  it("peer, big squad: 4 given and 4 received each, anonymous with the 3-person threshold", () => {
    const preview = relationPreview(state({ ...BIG_SQUAD, subject: "each_other" }), DATA)!;
    expect(sentenceText(preview.sentence)).toBe(
      "Ada Kaya, squad'ından 4 kişiyi değerlendirir. Onu da 4 kişi değerlendirir.",
    );
    expect(preview.sentence.filter((part) => part.strong).map((part) => part.text)).toEqual(["Ada Kaya", "4 kişiyi"]);
    expect(preview.from.label).toBe("Ada Kaya");
    expect(preview.to.label).toBe("4 ekip arkadaşı");
    expect(preview.to.people).toHaveLength(4);
    expect(preview.taskCount).toBe(24);
    expect(preview.tags).toEqual(["24 görev", "Anonim", "En az 3 kişi eşiği"]);
  });

  it("peer, small squad: everyone evaluates everyone else", () => {
    const preview = relationPreview(state({ ...SMALL_SQUAD, subject: "each_other" }), DATA)!;
    expect(sentenceText(preview.sentence)).toBe(
      "İlker Öz, squad'ından 2 kişiyi değerlendirir. Onu da 2 kişi değerlendirir.",
    );
    expect(preview.taskCount).toBe(6);
  });

  it("peer, both squads of a sprint: peers stay inside each squad", () => {
    expect(relationTaskCount(state({ audienceMode: "sprint", sprintIds: [9], subject: "each_other" }), DATA)).toBe(30);
  });

  it("peer, one person alone in the selection: nobody to evaluate", () => {
    const preview = relationPreview(state({ audienceMode: "person", personIds: ["a1"], subject: "each_other" }), DATA)!;
    expect(sentenceText(preview.sentence)).toBe("Ada Kaya için squad'da değerlendirecek başka kişi yok.");
    expect(preview.taskCount).toBe(0);
  });

  it("peer, mentors: no squad, no peer tasks", () => {
    expect(relationTaskCount(state({ audienceMode: "mentors", subject: "each_other" }), DATA)).toBe(0);
  });

  it("peer with nobody chosen: general sentence", () => {
    const preview = relationPreview(state({ ...NOBODY, subject: "each_other" }), DATA)!;
    expect(sentenceText(preview.sentence)).toBe(
      "Herkes squad'ından en fazla 4 kişiyi değerlendirir. Onu da en fazla 4 kişi değerlendirir.",
    );
    expect(preview.to.people).toEqual([]);
    expect(preview.tags).toEqual(["0 görev", "Anonim", "En az 3 kişi eşiği"]);
  });

  it("person: the others evaluate the chosen person; they do not evaluate themself", () => {
    const preview = relationPreview(state({ ...BIG_SQUAD, subject: "person", subjectPersonId: "a3" }), DATA)!;
    expect(sentenceText(preview.sentence)).toBe("5 kişi, Cem Ak hakkında yanıt verir.");
    expect(preview.from.people).toHaveLength(4);
    expect(preview.from.people.map((p) => p.id)).not.toContain("a3");
    expect(preview.to).toMatchObject({ label: "Cem Ak", people: [{ initials: "CA" }] });
    expect(preview.taskCount).toBe(5);
    // Participant → participant is no relation of AGENTS.md §6 (PO decision pending): no anonymity tag.
    expect(preview.tags).toEqual(["5 görev"]);
  });

  it("person, nobody to evaluate chosen yet: general target", () => {
    const preview = relationPreview(state({ ...SMALL_SQUAD, subject: "person" }), DATA)!;
    expect(sentenceText(preview.sentence)).toBe("3 kişi, seçtiğin kişi hakkında yanıt verir.");
    expect(preview.to).toMatchObject({ label: "Seçtiğin kişi", people: [] });
    expect(preview.taskCount).toBe(3);
    expect(preview.tags).toEqual(["3 görev"]);
  });

  it("person, participants evaluate a mentor: anonymous, no 3-person threshold (068-C)", () => {
    const preview = relationPreview(state({ ...SMALL_SQUAD, subject: "person", subjectPersonId: "m1" }), DATA)!;
    expect(sentenceText(preview.sentence)).toBe("3 kişi, Mehmet Mentor hakkında yanıt verir.");
    expect(preview.tags).toEqual(["3 görev", "Anonim"]);
  });

  it("person, mentors evaluate a participant: not anonymous (068-C)", () => {
    const preview = relationPreview(state({ audienceMode: "mentors", subject: "person", subjectPersonId: "a1" }), DATA)!;
    expect(sentenceText(preview.sentence)).toBe("1 kişi, Ada Kaya hakkında yanıt verir.");
    expect(preview.tags).toEqual(["1 görev", "Anonim değil"]);
  });

  it("person, a mentor evaluates themself among the mentors: no relation, no anonymity tag", () => {
    const preview = relationPreview(state({ audienceMode: "mentors", subject: "person", subjectPersonId: "m1" }), DATA)!;
    expect(preview.tags).toEqual(["0 görev"]);
  });

  it("person with nobody filling in: general sentence", () => {
    const preview = relationPreview(state({ ...NOBODY, subject: "person" }), DATA)!;
    expect(sentenceText(preview.sentence)).toBe("Seçilen kişiler, seçtiğin kişi hakkında yanıt verir.");
    expect(preview.taskCount).toBe(0);
  });

  it("program: one task per person, the experience is evaluated", () => {
    const preview = relationPreview(state({ ...SMALL_SQUAD, subject: "program" }), DATA)!;
    expect(sentenceText(preview.sentence)).toBe(
      "3 kişi programı ya da etkinliği değerlendirir. Bir kişi değil, deneyim değerlendirilir.",
    );
    expect(preview.to).toMatchObject({ program: true, label: "Program ya da etkinlik" });
    expect(preview.taskCount).toBe(3);
    expect(preview.tags).toEqual(["3 görev"]);
  });

  it("program with nobody chosen: general sentence", () => {
    const preview = relationPreview(state({ ...NOBODY, subject: "program" }), DATA)!;
    expect(sentenceText(preview.sentence)).toBe(
      "Seçilen kişiler programı ya da etkinliği değerlendirir. Bir kişi değil, deneyim değerlendirilir.",
    );
  });
});

describe("anonymity of a relation (068-C, AGENTS.md §6 and results/rater-identity)", () => {
  it("maps 'Belirli bir kişi' onto a rater type only where AGENTS.md has one", () => {
    const people = DATA;
    expect(personRelationRaterType({ audienceMode: "squad", subjectPersonId: "m1" }, people)).toBe("member_to_mentor");
    expect(personRelationRaterType({ audienceMode: "person", subjectPersonId: "m1" }, people)).toBe("member_to_mentor");
    expect(personRelationRaterType({ audienceMode: "mentors", subjectPersonId: "a2" }, people)).toBe("mentor");
    expect(personRelationRaterType({ audienceMode: "squad", subjectPersonId: "a2" }, people)).toBeNull();
    expect(personRelationRaterType({ audienceMode: "mentors", subjectPersonId: "m1" }, people)).toBeNull();
    expect(personRelationRaterType({ audienceMode: "squad", subjectPersonId: null }, people)).toBeNull();
    expect(personRelationRaterType({ audienceMode: "squad", subjectPersonId: "unknown" }, people)).toBeNull();
  });

  it("tags every relation as the results show it", () => {
    expect(anonymityTags("self")).toEqual(["Anonim değil"]);
    expect(anonymityTags("teammate")).toEqual(["Anonim", "En az 3 kişi eşiği"]);
    expect(anonymityTags("mentor")).toEqual(["Anonim değil"]);
    expect(anonymityTags("program_team")).toEqual(["Anonim değil"]);
    expect(anonymityTags("member_to_mentor")).toEqual(["Anonim"]);
    expect(anonymityTags("member_to_program_team")).toEqual(["Anonim"]);
    expect(anonymityTags(null)).toEqual([]);
  });
});
