import { describe, expect, it } from "vitest";

import { issuesToCsv } from "./issues-csv";

describe("issuesToCsv", () => {
  it("writes a Turkish Excel friendly CSV", () => {
    const csv = issuesToCsv([
      { rowNumber: null, column: null, message: "Dosya boş.", severity: "error" },
      {
        rowNumber: 4,
        column: "Puan",
        message: "Puan 1 ile 5 arasında olmalıdır.",
        severity: "error",
        problem: "invalid",
      },
      { rowNumber: 5, column: "E-posta", message: "E-posta zorunludur.", severity: "error", problem: "invalid", missing: "required" },
      {
        rowNumber: 6,
        column: "E-posta",
        message: "Bu e-postayla bir katılımcı bulunamadı.",
        severity: "error",
        problem: "unmatched",
      },
      { rowNumber: 7, column: "Soru metni", message: "Bu soru dönemde zaten var.", severity: "warning" },
      {
        rowNumber: 8,
        column: "Not",
        message: "Not boş bırakılmış (isteğe bağlı).",
        severity: "info",
        missing: "optional",
      },
    ]);

    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv.slice(1).split("\r\n")).toEqual([
      "Satır;Sütun;Tür;Neden",
      "Dosya;;Hata;Dosya boş.",
      "4;Puan;Geçersiz;Puan 1 ile 5 arasında olmalıdır.",
      "5;E-posta;Zorunlu alan eksik;E-posta zorunludur.",
      "6;E-posta;Eşleşmedi;Bu e-postayla bir katılımcı bulunamadı.",
      "7;Soru metni;Atlandı;Bu soru dönemde zaten var.",
      "8;Not;İsteğe bağlı alan boş;Not boş bırakılmış (isteğe bağlı).",
    ]);
  });

  it("stops text from the file running as an Excel formula", () => {
    const csv = issuesToCsv([
      { rowNumber: 2, column: "=HYPERLINK(1)", message: "-1+1", severity: "error" },
    ]);

    expect(csv.slice(1).split("\r\n")[1]).toBe("2;'=HYPERLINK(1);Hata;'-1+1");
  });
});
