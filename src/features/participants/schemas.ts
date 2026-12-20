// "Kişi ekle" form: participant, program team, director or mentor. The same
// schema checks the form and the Server Action (ADR-0007). Fields stay strings
// (the <select>/<input> values, "" = not chosen) so the parsed values can be
// sent to the action and parsed again unchanged; which fields are required
// depends on the kind.
import { z } from "zod";

import { isCalendarDay } from "@/features/iteration/schemas";

import { isPersonKind, isSquadRole, PERSON_KIND_LABELS, type PersonKind } from "./roster";

export const PERSON_NAME_MAX_LENGTH = 100;
export const EMAIL_MAX_LENGTH = 254;

export const PARTICIPANT_MESSAGES = {
  kindRequired: "Kişi türünü seçin.",
  nameRequired: "Adı yazın.",
  surnameRequired: "Soyadı yazın.",
  nameTooLong: `En fazla ${PERSON_NAME_MAX_LENGTH} karakter olabilir.`,
  emailRequired: "E-posta adresini yazın.",
  emailInvalid: "Geçerli bir e-posta adresi yazın (ör. ad.soyad@ornek.com).",
  emailTaken: "Bu e-posta zaten kayıtlı. Başka bir adres yazın.",
  squadRequired: "Bir squad seçin.",
  roleRequired: "Bir rol seçin.",
  joinedOnRequired: "Katılım tarihini seçin.",
  invalidForm: "Formdaki hataları düzeltin.",
  invalidData: "Bilgiler kaydedilemedi. Seçimleri kontrol edin.",
  forbidden: "Bu işlem için yetkiniz yok.",
  unexpected: "Kişi eklenemedi. Lütfen tekrar deneyin.",
} as const;

const M = PARTICIPANT_MESSAGES;

/** Submit button text per kind ("Katılımcı ekle", "Mentor ekle"…). */
export function addButtonLabel(kind: PersonKind): string {
  return `${PERSON_KIND_LABELS[kind]} ekle`;
}

/** Which optional fields a kind uses. */
export function fieldsForKind(kind: PersonKind): { squad: "required" | "optional" | null; roleAndDate: boolean } {
  if (kind === "katilimci") return { squad: "required", roleAndDate: true };
  if (kind === "mentor") return { squad: "optional", roleAndDate: false };
  return { squad: null, roleAndDate: false };
}

function nameField(requiredMessage: string) {
  return z.string().trim().min(1, requiredMessage).max(PERSON_NAME_MAX_LENGTH, M.nameTooLong);
}

const SQUAD_ID = /^[1-9]\d*$/;

export const participantFormSchema = z
  .object({
    kind: z.string().refine(isPersonKind, M.kindRequired),
    name: nameField(M.nameRequired),
    surname: nameField(M.surnameRequired),
    email: z
      .string()
      .trim()
      .min(1, M.emailRequired)
      .max(EMAIL_MAX_LENGTH, M.emailInvalid)
      .pipe(z.email(M.emailInvalid))
      .transform((value) => value.toLowerCase()),
    squadId: z.string().trim(),
    squadRole: z.string().trim(),
    joinedOn: z.string().trim(),
  })
  .superRefine((values, ctx) => {
    if (!isPersonKind(values.kind)) return;
    const fields = fieldsForKind(values.kind);
    const squadChosen = values.squadId !== "";
    if (fields.squad === "required" && !SQUAD_ID.test(values.squadId)) {
      ctx.addIssue({ code: "custom", path: ["squadId"], message: M.squadRequired });
    }
    if (fields.squad === "optional" && squadChosen && !SQUAD_ID.test(values.squadId)) {
      ctx.addIssue({ code: "custom", path: ["squadId"], message: M.squadRequired });
    }
    if (fields.roleAndDate) {
      if (!isSquadRole(values.squadRole)) {
        ctx.addIssue({ code: "custom", path: ["squadRole"], message: M.roleRequired });
      }
      if (!isCalendarDay(values.joinedOn)) {
        ctx.addIssue({ code: "custom", path: ["joinedOn"], message: M.joinedOnRequired });
      }
    }
  });

export type ParticipantFormInput = z.input<typeof participantFormSchema>;
export type ParticipantFormValues = z.output<typeof participantFormSchema>;

// ---- Edit and delete (EK 3) ----

export const PERSON_EDIT_MESSAGES = {
  notFound: "Kişi bulunamadı. Liste güncellenmiş olabilir.",
  invalidData: "Bilgiler kaydedilemedi. Seçimleri kontrol edin.",
  unexpected: "Değişiklikler kaydedilemedi. Lütfen tekrar deneyin.",
  deleteSelf: "Kendi hesabınızı silemezsiniz.",
  deleteUnexpected: "Kişi silinemedi. Lütfen tekrar deneyin.",
  deleted: "Kişi silindi.",
  deactivated: "Kişinin değerlendirme kayıtları olduğu için silinmedi, pasife alındı.",
  saved: "Değişiklikler kaydedildi.",
} as const;

/** A person's id (ortak.users.id, uuid) from the address or a button. */
export const personIdSchema = z.guid();

/**
 * "Düzenle": name, surname, email; for participants also squad and role.
 * "" means "no change" for squad and role (the database keeps the current one).
 */
export const personEditSchema = z.object({
  name: nameField(M.nameRequired),
  surname: nameField(M.surnameRequired),
  email: z
    .string()
    .trim()
    .min(1, M.emailRequired)
    .max(EMAIL_MAX_LENGTH, M.emailInvalid)
    .pipe(z.email(M.emailInvalid))
    .transform((value) => value.toLowerCase()),
  squadId: z
    .string()
    .trim()
    .refine((value) => value === "" || SQUAD_ID.test(value), M.squadRequired),
  squadRole: z
    .string()
    .trim()
    .refine((value) => value === "" || isSquadRole(value), M.roleRequired),
});

export type PersonEditInput = z.input<typeof personEditSchema>;
export type PersonEditValues = z.output<typeof personEditSchema>;
