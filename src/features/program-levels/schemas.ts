// Program düzeyi seviye formu ve Server Action doğrulama şemaları (US 5.1.1, CU-z8r3feb5ym).
// Aynı şema hem istemci formunda hem sunucuda kullanılır (ADR-0007).
import { z } from "zod";

import { PROGRAM_LEVEL_MESSAGES } from "./rules";

export const saveProgramLevelSchema = z.object({
  periodId: z.guid({ error: PROGRAM_LEVEL_MESSAGES.periodInvalid }),
  levelId: z.guid({ error: PROGRAM_LEVEL_MESSAGES.levelRequired }),
});

export const deleteProgramLevelSchema = z.object({
  periodId: z.guid({ error: PROGRAM_LEVEL_MESSAGES.periodInvalid }),
});

export type SaveProgramLevelInput = z.input<typeof saveProgramLevelSchema>;
export type SaveProgramLevelData = z.output<typeof saveProgramLevelSchema>;
export type DeleteProgramLevelInput = z.input<typeof deleteProgramLevelSchema>;
