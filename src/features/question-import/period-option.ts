// US 1.2.6 – how a period is shown in the upload form's period list.
import { z } from "zod";

export type PeriodOption = { id: string; label: string };

/** The columns the form reads from deg360.periods. */
export const periodOptionRowSchema = z.object({
  id: z.string(),
  title: z.string().nullable(),
  starts_at: z.string(),
  ends_at: z.string(),
});

export type PeriodOptionRow = z.infer<typeof periodOptionRowSchema>;

const dateFormat = new Intl.DateTimeFormat("tr-TR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Europe/Istanbul",
});

/** "Sprint 3 dönemi (01.12.2026 – 14.12.2026)"; the dates alone when there is no title. */
export function toPeriodOption(row: PeriodOptionRow): PeriodOption {
  const dates = `${dateFormat.format(new Date(row.starts_at))} – ${dateFormat.format(new Date(row.ends_at))}`;
  const title = row.title?.trim();
  return { id: row.id, label: title ? `${title} (${dates})` : `Dönem ${dates}` };
}
