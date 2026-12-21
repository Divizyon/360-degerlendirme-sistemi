import { z } from "zod";

export const COMPETENCY_TYPES = ["common", "domain_specific"] as const;
export type CompetencyType = (typeof COMPETENCY_TYPES)[number];

export const COMPETENCY_TYPE_LABELS: Record<CompetencyType, string> = {
  common: "Ortak",
  domain_specific: "Alana özgü",
};

export const COMPETENCY_STATUS_LABELS = {
  active: "Aktif",
  inactive: "Pasif",
} as const;

export const COMPETENCY_NAME_MAX_LENGTH = 120;
export const COMPETENCY_DESCRIPTION_MAX_LENGTH = 500;

export type CompetencyItem = {
  id: string;
  name: string;
  type: CompetencyType;
  description: string | null;
  isActive: boolean;
};

/** Normalizes a competency name for case-insensitive Turkish uniqueness checks. */
export function normalizeCompetencyName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLocaleLowerCase("tr-TR");
}

export const competencyFormSchema = z.object({
  name: z
    .string()
    .transform((value) => value.trim().replace(/\s+/g, " "))
    .pipe(
      z
        .string()
        .min(1, "Yetkinlik adı zorunludur.")
        .max(
          COMPETENCY_NAME_MAX_LENGTH,
          `Yetkinlik adı en fazla ${COMPETENCY_NAME_MAX_LENGTH} karakter olabilir.`,
        ),
    ),
  type: z.enum(COMPETENCY_TYPES, { message: "Yetkinlik türü seçin." }),
  description: z
    .string()
    .transform((value) => value.trim())
    .pipe(
      z
        .string()
        .max(
          COMPETENCY_DESCRIPTION_MAX_LENGTH,
          `Açıklama en fazla ${COMPETENCY_DESCRIPTION_MAX_LENGTH} karakter olabilir.`,
        ),
    ),
});

export type CompetencyFormInput = z.input<typeof competencyFormSchema>;
export type CompetencyFormOutput = z.output<typeof competencyFormSchema>;

export const updateCompetencySchema = competencyFormSchema.extend({
  id: z.string().uuid("Geçersiz yetkinlik kimliği."),
});

export const setCompetencyActiveSchema = z.object({
  id: z.string().uuid("Geçersiz yetkinlik kimliği."),
  isActive: z.boolean(),
});
