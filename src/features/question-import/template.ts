// US 1.2.6 AC1: the downloadable template.
// Only CSV for now: read-excel-file cannot write XLSX, and the libraries
// that can (xlsx, exceljs) are not allowed (Tech Lead decision).
import Papa from "papaparse";

import { QUESTION_IMPORT_COLUMNS } from "./schemas";

export const QUESTION_TEMPLATE_FILE_NAME = "soru-sablonu.csv";

/**
 * Header row plus one example per question type. The examples use a real
 * competency name so the file can be uploaded as it is to try the flow.
 */
export function buildQuestionTemplateCsv(exampleCompetency = "İletişim"): string {
  const { body, questionType, competency, raterTypes, options } = QUESTION_IMPORT_COLUMNS;

  const csv = Papa.unparse(
    {
      fields: [body.header, questionType.header, competency.header, raterTypes.header, options.header],
      data: [
        [
          "Ekip arkadaşlarına açık ve anlaşılır geri bildirim verir.",
          "Ölçek",
          exampleCompetency,
          "Öz; Akran; Mentor -> Üye",
          "",
        ],
        [
          "Toplantılarda fikrini ne sıklıkla paylaşır?",
          "Çoktan seçmeli",
          exampleCompetency,
          "Akran; Mentor -> Üye",
          "Her zaman=5; Çoğu zaman=4; Bazen=3; Nadiren=2; Hiçbir zaman=1",
        ],
        [
          "Bu kişinin iletişimde geliştirmesi gereken bir yön var mı?",
          "Açık uçlu",
          exampleCompetency,
          "Akran",
          "",
        ],
      ],
    },
    // Same format as the issue list: Excel in Turkish opens it in columns.
    { delimiter: ";" },
  );
  return `﻿${csv}`;
}
