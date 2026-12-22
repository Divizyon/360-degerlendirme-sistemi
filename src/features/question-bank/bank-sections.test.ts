import { describe, expect, it } from "vitest";

import { BANK_INVENTORY_PATH, bankSectionHref, readBankSection } from "./bank-sections";
import { questionSetHref } from "@/features/inventory-questions/question-set";

describe("readBankSection", () => {
  it("opens the inventory tab with ?bolum=envanter", () => {
    expect(readBankSection({ bolum: "envanter" })).toBe("inventory");
    expect(readBankSection({ bolum: ["envanter", "x"] })).toBe("inventory");
  });

  it("falls back to sprint questions", () => {
    expect(readBankSection({})).toBe("normal");
    expect(readBankSection({ bolum: "arsiv" })).toBe("normal");
  });
});

describe("tab links", () => {
  it("builds both tab addresses", () => {
    expect(bankSectionHref("normal")).toBe("/soru-havuzu");
    expect(bankSectionHref("inventory")).toBe("/soru-havuzu?bolum=envanter");
  });

  it("keeps the iteration picker on the chosen page", () => {
    expect(questionSetHref(7)).toBe("/envanter-sorulari?iterasyon=7");
    expect(questionSetHref(7, BANK_INVENTORY_PATH)).toBe("/soru-havuzu?bolum=envanter&iterasyon=7");
  });
});
