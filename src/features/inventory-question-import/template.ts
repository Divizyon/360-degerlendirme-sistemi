// The downloadable template of the inventory question upload: header row and one example per answer kind.
// CSV only, like the sprint question template (no XLSX writer is allowed).
import Papa from "papaparse";

import { ANSWER_KIND_LABELS } from "@/features/inventory-questions/schemas";

import { INVENTORY_IMPORT_COLUMNS } from "./schemas";

export const INVENTORY_TEMPLATE_FILE_NAME = "envanter-soru-sablonu.csv";

export function buildInventoryTemplateCsv(): string {
  const { section, body, kind, options } = INVENTORY_IMPORT_COLUMNS;
  const csv = Papa.unparse(
    {
      fields: [section.header, body.header, kind.header, options.header],
      data: [
        ["Teknik", "Yeni bir teknolojiyi kendi başıma öğrenebilirim.", ANSWER_KIND_LABELS.single_scored, "Hiç katılmıyorum=1; Katılmıyorum=2; Kararsızım=3; Katılıyorum=4; Tamamen katılıyorum=5"],
        ["İletişim", "Ekipte en çok hangi kanaldan iletişim kurarsın?", ANSWER_KIND_LABELS.single, "Yüz yüze; Mesaj; Toplantı"],
        ["İletişim", "Hangi konularda desteğe ihtiyaç duyuyorsun?", ANSWER_KIND_LABELS.multiple, "Planlama; Kod incelemesi; Sunum"],
        ["Genel", "Programdan en çok ne bekliyorsun?", ANSWER_KIND_LABELS.open_ended, ""],
      ],
    },
    // Same format as the sprint template: Excel in Turkish opens it in columns.
    { delimiter: ";" },
  );
  return `﻿${csv}`;
}
