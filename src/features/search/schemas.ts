import { z } from "zod";

/** deg360.search_global satırları. Bilinmeyen tür gelirse satır atlanır (search.ts). */
export const searchRowsSchema = z.array(
  z.object({
    kind: z.string(),
    id: z.coerce.string(),
    title: z
      .string()
      .nullable()
      .transform((value) => value ?? ""),
    subtitle: z
      .string()
      .nullable()
      .transform((value) => value ?? ""),
  }),
);

export type SearchRow = z.infer<typeof searchRowsSchema>[number];
