import { describe, expect, it } from "vitest";

import { newInventoryQuestion } from "@/features/inventory-questions/inventory-question-form";

import { processInventoryQuestionFile } from "./process";
import { parseInventoryOptions } from "./schemas";
import { buildInventoryTemplateCsv } from "./template";

const HEADER = "Bölüm;Soru metni;Cevap türü;Seçenekler";
const csv = (lines: string[], name = "envanter.csv") => ({ name, bytes: new TextEncoder().encode(lines.join("\r\n")) });
const existing = [{ ...newInventoryQuestion("Teknik"), body: "Kod yazarken testi önceden düşünürüm." }];

describe("parseInventoryOptions", () => {
  it("reads scored and unscored options", () => {
    expect(parseInventoryOptions("Hiç=1; Bazen=3,5; Her zaman=5", "single_scored")).toEqual([
      { label: "Hiç", score: "1" },
      { label: "Bazen", score: "3,5" },
      { label: "Her zaman", score: "5" },
    ]);
    expect(parseInventoryOptions("Evet; Hayır", "single")).toEqual([
      { label: "Evet", score: "" },
      { label: "Hayır", score: "" },
    ]);
  });

  it("explains options that do not fit the answer kind", () => {
    expect(parseInventoryOptions("Evet=1; Hayır=2", "multiple")).toMatch(/puan yazılmaz/);
    expect(parseInventoryOptions("Evet; Hayır", "single_scored")).toMatch(/puanı yok/);
    expect(parseInventoryOptions("Tek", "single")).toMatch(/En az 2/);
    expect(parseInventoryOptions("A; B", "open_ended")).toMatch(/Açık uçlu/);
    expect(parseInventoryOptions("", "open_ended")).toEqual([]);
  });
});

describe("processInventoryQuestionFile", () => {
  it("accepts the downloadable template as it is", async () => {
    const preview = await processInventoryQuestionFile({ name: "sablon.csv", bytes: new TextEncoder().encode(buildInventoryTemplateCsv()) }, []);
    expect(preview.ok && preview.rows.map((row) => row.data.kind)).toEqual(["single_scored", "single", "multiple", "open_ended"]);
    expect(preview.ok && preview.errors).toEqual([]);
  });

  it("skips texts already in the set or earlier in the file, and lists bad rows", async () => {
    const preview = await processInventoryQuestionFile(
      csv([
        HEADER,
        "Teknik;kod yazarken  testi önceden düşünürüm.;Puanlı;\"Az=1; Çok=5\"",
        "İletişim;Fikrimi açıkça söylerim.;Tek seçim, puanlı;\"Az=1; Çok=5\"",
        "İletişim;Fikrimi açıkça söylerim.;Tek seçim, puanlı;\"Az=1; Çok=5\"",
        "İletişim;Toplantıya hazırlıklı gelirim.;Bilinmeyen tür;",
        ";Bölümsüz soru;Açık uçlu;",
        "Genel;Puanı aralık dışı;Puanlı;\"Az=0; Çok=9\"",
      ]),
      existing,
    );
    if (!preview.ok) throw new Error("file not read");
    expect(preview.rows.map((row) => [row.rowNumber, row.data.body])).toEqual([[3, "Fikrimi açıkça söylerim."]]);
    expect(preview.warnings.map((issue) => issue.rowNumber)).toEqual([2, 4]);
    expect([...new Set(preview.errors.map((issue) => issue.rowNumber))].toSorted()).toEqual([5, 6, 7]);
    expect(preview.totalRows).toBe(6);
  });

  it("reports a missing column for the whole file", async () => {
    const preview = await processInventoryQuestionFile(csv(["Bölüm;Soru metni", "Genel;Soru"]), []);
    expect(preview.ok && preview.rows).toEqual([]);
    expect(preview.ok && preview.errors[0]?.message).toMatch(/"Cevap türü" sütunu dosyada yok/);
  });
});
