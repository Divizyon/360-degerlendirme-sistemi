// Ekip detayı ve eski sprint detayı adresleri (088): geçersiz sprint/ekip 404, eski adres sonuçlar sayfasına yönlenir,
// örnek veri adresi ("ornek-…") 404.
import { describe, expect, it } from "vitest";

import { legacySprintDetailRedirect, parseTeamDetailTarget } from "./routes";

describe("parseTeamDetailTarget", () => {
  it("sayısal sprint ve ekip; dönem ?iterasyon= ile", () => {
    expect(parseTeamDetailTarget("41", "7", { iterasyon: "12" })).toEqual({ sprintId: 41, teamId: 7, iterationId: 12 });
    expect(parseTeamDetailTarget("41", "7", {})).toEqual({ sprintId: 41, teamId: 7, iterationId: null });
    expect(parseTeamDetailTarget("41", "7", { iterasyon: "abc" })).toEqual({ sprintId: 41, teamId: 7, iterationId: null });
  });

  it("geçersiz sprint ya da ekip: null (404)", () => {
    expect(parseTeamDetailTarget("ornek-360-degerlendirme", "7", {})).toBeNull();
    expect(parseTeamDetailTarget("41", "abc", {})).toBeNull();
    expect(parseTeamDetailTarget("0", "7", {})).toBeNull();
    expect(parseTeamDetailTarget("41", "-3", {})).toBeNull();
    expect(parseTeamDetailTarget("4.5", "7", {})).toBeNull();
  });
});

describe("legacySprintDetailRedirect", () => {
  it("eski sprint detayı sonuçlar sayfasına, sprint seçili olarak (varsa dönemle) yönlenir", () => {
    expect(legacySprintDetailRedirect("41", {})).toBe("/sonuclar/ekipler?sprint=41");
    expect(legacySprintDetailRedirect("41", { iterasyon: "12" })).toBe("/sonuclar/ekipler?iterasyon=12&sprint=41");
    expect(legacySprintDetailRedirect("41", { iterasyon: "x" })).toBe("/sonuclar/ekipler?sprint=41");
  });

  it("örnek veri adresi ve sayısal olmayan anahtar: null (404)", () => {
    expect(legacySprintDetailRedirect("ornek-360-degerlendirme", {})).toBeNull();
    expect(legacySprintDetailRedirect("abc", { iterasyon: "12" })).toBeNull();
  });
});
