import { z } from "zod";

export const OTP_LENGTH = 6;

export const emailStepSchema = z.object({
  email: z
    .string({ error: "E-posta zorunludur." })
    .trim()
    .min(1, { error: "E-posta zorunludur.", abort: true })
    .pipe(z.email({ error: "Geçerli bir e-posta adresi girin." })),
});

export const codeStepSchema = z.object({
  code: z
    .string({ error: "Kod zorunludur." })
    // Codes pasted from email often carry spaces ("123 456").
    .overwrite((value) => value.replace(/\s/g, ""))
    .min(1, { error: "Kod zorunludur.", abort: true })
    .regex(new RegExp(`^\\d{${OTP_LENGTH}}$`), {
      error: `Kod ${OTP_LENGTH} haneli bir sayı olmalı. E-postanızdaki kodu girin.`,
    }),
});

export type EmailStepValues = z.infer<typeof emailStepSchema>;
export type CodeStepValues = z.infer<typeof codeStepSchema>;
