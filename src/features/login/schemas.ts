import { z } from "zod";

export const loginFormSchema = z.object({
  email: z
    .string({ error: "E-posta zorunludur." })
    .trim()
    .min(1, { error: "E-posta zorunludur.", abort: true })
    .pipe(z.email({ error: "Geçerli bir e-posta adresi girin." })),
  password: z
    .string({ error: "Şifre zorunludur." })
    .min(1, { error: "Şifre zorunludur." }),
});

export type LoginFormValues = z.infer<typeof loginFormSchema>;
