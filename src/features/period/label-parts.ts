// Joins the parts of a period label ("Sprint 3 · Çınar · 2. değerlendirme"). A sprint named after its
// squad (local seed: sprint "Program İzleme", squad "Program İzleme") is written once (test raporu E5).

/** Parts joined with " · ", leaving out empty and "—" parts and a part equal to the one before it. */
export function joinLabelParts(parts: readonly (string | null | undefined)[]): string {
  const kept: string[] = [];
  for (const part of parts) {
    const text = part?.trim();
    if (!text || text === "—") continue;
    const previous = kept.at(-1);
    if (previous !== undefined && previous.toLocaleLowerCase("tr") === text.toLocaleLowerCase("tr")) continue;
    kept.push(text);
  }
  return kept.join(" · ");
}
