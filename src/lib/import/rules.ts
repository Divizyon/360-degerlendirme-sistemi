import { z } from "zod";

// Aktarımlarda ortak kullanılan satır kuralları (US 2.4.2, T2.4.2-1).
// Her aktarım kendi Zod satır şemasını bu kurallarla kurar. Boş hücreler
// undefined gelebilir; boşluktan ibaret değer de boş sayılır.
// Eşleştirme büyük-küçük harf ve baştaki/sondaki boşluklara bakmaz (Türkçe harflerle).

export type ParticipantRef = { id: string; email: string };
export type CompetencyRef = { id: string; name: string };
export type ScoreValue = number | "cannotEvaluate";

/**
 * Sorunun türü, deg360.import_row_status değerleriyle aynı adlarla:
 * - unmatched: kişi ya da yetkinlik bulunamadı; elle eşleştirilerek düzeltilebilir (US 2.4.4).
 * - invalid: değer bozuk ya da eksik; dosyada düzeltilmesi gerekir.
 */
export type ImportProblem = "unmatched" | "invalid";

// Eşleşme hatalarına Zod'un `params` alanıyla eklenen etiket.
const UNMATCHED_PARAMS = { problem: "unmatched" } as const;

const MIN_SCORE = 1;
const MAX_SCORE = 5;
const CANNOT_EVALUATE = "değerlendiremiyorum";

const emailFormat = z.email();
const numberText = z.string().regex(/^-?\d+([.,]\d+)?$/);
const scaleScore = z.number().int().min(MIN_SCORE).max(MAX_SCORE);

function normalize(value: string): string {
  return value.trim().toLocaleLowerCase("tr");
}

/** Boş ya da yalnızca boşluk olan değeri "zorunlu" hatasıyla reddeder, kalanı kırpılmış verir. */
function requiredText(label: string) {
  const required = `${label} zorunludur.`;
  return z
    .string({ error: required })
    .trim()
    .min(1, { error: required });
}

/** Katılımcı e-postasını kontrol eder ve katılımcının kimliğini döndürür. */
export function participantEmail(participants: ParticipantRef[], label = "E-posta") {
  const idByEmail = new Map(participants.map((p) => [normalize(p.email), p.id]));

  return requiredText(label).transform((value, ctx) => {
    const email = normalize(value);
    if (!emailFormat.safeParse(email).success) {
      ctx.addIssue({
        code: "custom",
        message: `${label} geçerli bir e-posta adresi değil (girilen: ${value}).`,
      });
      return z.NEVER;
    }
    const id = idByEmail.get(email);
    if (id === undefined) {
      ctx.addIssue({
        code: "custom",
        message: `Bu e-postayla bir katılımcı bulunamadı (girilen: ${value}).`,
        params: UNMATCHED_PARAMS,
      });
      return z.NEVER;
    }
    return id;
  });
}

/** Yetkinlik adını kontrol eder ve yetkinliğin kimliğini döndürür. */
export function competencyName(competencies: CompetencyRef[], label = "Yetkinlik") {
  const idByName = new Map(competencies.map((c) => [normalize(c.name), c.id]));

  return requiredText(label).transform((value, ctx) => {
    const id = idByName.get(normalize(value));
    if (id === undefined) {
      ctx.addIssue({
        code: "custom",
        message: `'${value}' adında bir yetkinlik yok.`,
        params: UNMATCHED_PARAMS,
      });
      return z.NEVER;
    }
    return id;
  });
}

/** Bir Zod hatasının türü: eşleşme hatası mı, geçersiz değer mi? */
export function issueProblem(issue: z.core.$ZodIssue): ImportProblem {
  return issue.code === "custom" && issue.params?.problem === UNMATCHED_PARAMS.problem
    ? "unmatched"
    : "invalid";
}

/**
 * Bir satırın türü. Satırda tek bir geçersiz değer bile varsa satır "invalid"dır:
 * eşleştirme yapılsa da satır kurtulmaz. Yalnızca eşleşme hatası varsa "unmatched".
 */
export function rowProblem(issues: readonly z.core.$ZodIssue[]): ImportProblem {
  if (issues.length === 0) return "invalid";
  return issues.every((issue) => issueProblem(issue) === "unmatched") ? "unmatched" : "invalid";
}

/** 1–5 arası tam sayı puanı ya da "Değerlendiremiyorum" cevabını kabul eder. */
export function score(label = "Puan") {
  return requiredText(label).transform((value, ctx): ScoreValue => {
    if (normalize(value) === CANNOT_EVALUATE) return "cannotEvaluate";

    if (!numberText.safeParse(value).success) {
      ctx.addIssue({
        code: "custom",
        message: `${label} bir sayı ya da "Değerlendiremiyorum" olmalıdır (girilen: ${value}).`,
      });
      return z.NEVER;
    }
    const parsed = scaleScore.safeParse(Number(value.replace(",", ".")));
    if (!parsed.success) {
      ctx.addIssue({
        code: "custom",
        message: `${label} ${MIN_SCORE} ile ${MAX_SCORE} arasında tam sayı olmalıdır (girilen: ${value}).`,
      });
      return z.NEVER;
    }
    return parsed.data;
  });
}
