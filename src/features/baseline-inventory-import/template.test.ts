import { describe, expect, it } from "vitest";

import { buildInventoryTemplateCsv, inventoryTemplateFileName } from "./template";

describe("buildInventoryTemplateCsv", () => {
  it("writes the e-mail column, one column per item and an example row", () => {
    const csv = buildInventoryTemplateCsv([
      { code: "M1", competencyId: "c-a", scored: true },
      { code: "M2", competencyId: "c-a", scored: false },
    ]);

    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv.slice(1).split("\r\n")).toEqual(["E-posta;M1;M2", "ornek.katilimci@example.com;4;"]);
  });
});

describe("inventoryTemplateFileName", () => {
  it("returns the Turkish CSV file name for baseline and end inventory", () => {
    expect(inventoryTemplateFileName("baseline_inventory")).toBe("baslangic-envanteri-sablonu.csv");
    expect(inventoryTemplateFileName("end_inventory")).toBe("bitis-envanteri-sablonu.csv");
  });
});
