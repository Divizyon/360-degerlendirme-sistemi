// Shared system state messages (US 0.1.1, T0.1.1-3).
// Only includes exact messages defined in docs/design/design-rules.md (Sections 6–7) and AC3.

export const SYSTEM_MESSAGES = {
  noEvaluation: "Değerlendirme yok",
  insufficientResponses: "Yeterli yanıt yok",
  noAssignments: "Atama yok",
  resultsVisibleWhenPublished: "Sonuçlar dönem yayımlanınca görünür.",
} as const;

export type SystemMessageKey = keyof typeof SYSTEM_MESSAGES;
