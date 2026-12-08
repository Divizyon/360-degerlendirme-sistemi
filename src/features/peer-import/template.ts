// US 2.2.1 – indirilebilir akran aktarım şablonu: seçilen dönemin sorularıyla.
// Yalnızca CSV (XLSX yazabilen kütüphane yok; Tech Lead kararı).
import Papa from "papaparse";

import { type InventoryItem, isChoiceItem } from "@/features/baseline-inventory-import/schemas";

import { RATEE_COLUMN, RATER_COLUMN, TIMESTAMP_COLUMN } from "./schemas";

export const PEER_TEMPLATE_FILE_NAME = "akran-aktarim-sablonu.csv";

function exampleAnswer(item: InventoryItem): string {
  if (item.scored) return "4";
  if (isChoiceItem(item)) return item.choices[0]?.label ?? "";
  return "";
}

/**
 * Başlık satırı ve iki örnek satır: değerlendireni belli ve anonim. Örnek
 * e-postalar gerçek kişilere ait değildir.
 */
export function buildPeerTemplateCsv(items: readonly InventoryItem[]): string {
  const answers = items.map(exampleAnswer);
  const csv = Papa.unparse(
    {
      fields: [TIMESTAMP_COLUMN.header, RATEE_COLUMN.header, RATER_COLUMN.header, ...items.map((item) => item.code)],
      data: [
        ["12.12.2026 14:05", "ornek.katilimci@example.com", "ornek.degerlendiren@example.com", ...answers],
        ["12.12.2026 14:20", "ornek.katilimci@example.com", "", ...answers],
      ],
    },
    // Hata listesiyle aynı biçim: Türkçe Excel sütunlara ayırarak açar.
    { delimiter: ";" },
  );
  return `﻿${csv}`;
}
