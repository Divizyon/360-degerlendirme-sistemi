// US 2.1.1 – indirilebilir envanter şablonu.
// Yalnızca CSV: read-excel-file XLSX yazamıyor; yazabilen kütüphaneler
// (xlsx, exceljs) yasak (Tech Lead kararı).
import Papa from "papaparse";

import { EMAIL_COLUMN, INVENTORY_CONFIG, type InventoryItem, type InventoryKind, isChoiceItem } from "./schemas";

/** Örnek satırdaki cevap: ölçekte 4, seçenekli maddede ilk seçenek (çok seçimlide ilk ikisi), açık uçluda boş. */
function exampleAnswer(item: InventoryItem): string {
  if (item.scored) return "4";
  if (isChoiceItem(item) && item.multiple) {
    return item.choices
      .slice(0, 2)
      .map((option) => option.label)
      .join(", ");
  }
  if (isChoiceItem(item)) return item.choices[0]?.label ?? "";
  return "";
}

export const END_INVENTORY_TEMPLATE_FILE_NAME = INVENTORY_CONFIG.end_inventory.templateFileName;

export function inventoryTemplateFileName(kind: InventoryKind): string {
  return INVENTORY_CONFIG[kind].templateFileName;
}

/** Başlık satırı ve bir örnek satır. Örnek e-posta gerçek bir kişiye ait değildir. */
export function buildInventoryTemplateCsv(items: InventoryItem[]): string {
  const csv = Papa.unparse(
    {
      fields: [EMAIL_COLUMN.header, ...items.map((item) => item.code)],
      data: [["ornek.katilimci@example.com", ...items.map(exampleAnswer)]],
    },
    // Hata listesiyle aynı biçim: Türkçe Excel sütunlara ayırarak açar.
    { delimiter: ";" },
  );
  return `﻿${csv}`;
}
