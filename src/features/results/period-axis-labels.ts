// Short period names for chart axes (Efe, 23 Ara): the long titles ran into each other under the journey chart
// ("Sprint 1 ara değerlendirme · 2. değerlendirme"). One line each: "Bahar S1 sonu", "S1 ara", "S2 ek". The full
// title stays in the tooltip and in the tables. The program name ("360° Değerlendirme · ") is dropped; a round
// ("2. değerlendirme") is kept only when two labels would otherwise be the same.

/** "360° Değerlendirme", "360 Değerlendirme": the program's name, not the period's. */
const PROGRAM_PART = /^360\s*°?\s*değerlendirme$/i;
const ROUND_PART = /^(\d+)\.\s*değerlendirme(si)?$/i;

type Parsed = { base: string; round: string | null };

function parse(title: string): Parsed {
  const parts = title
    .split(/\s+·\s+/)
    .map((part) => part.trim())
    .filter((part) => part !== "" && !PROGRAM_PART.test(part));
  let round: string | null = null;
  const kept = parts.filter((part) => {
    const match = ROUND_PART.exec(part);
    if (match) round = match[1]!;
    return !match;
  });
  const base = kept
    .map((part) =>
      part
        .replace(/\bsprint\s*(\d+)/gi, "S$1")
        .replace(/\s*\bdeğerlendirme(si)?\b/gi, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter(Boolean)
    .join(" ");
  return { base: base || title.trim(), round };
}

/** One short axis label per title; labels stay distinct (a round number, then the position, decides). */
export function compactPeriodLabels(titles: readonly string[]): string[] {
  const parsed = titles.map(parse);
  const count = (labels: readonly string[], label: string) => labels.filter((other) => other === label).length;
  const bases = parsed.map((item) => item.base);
  const withRound = parsed.map((item) =>
    count(bases, item.base) > 1 && item.round ? `${item.base} (${item.round})` : item.base,
  );
  return withRound.map((label, index) =>
    count(withRound, label) > 1 ? `${label} #${index + 1}` : label,
  );
}

/** A period title without the program's name: "360° Değerlendirme · Sprint 3 ara" → "Sprint 3 ara". */
export function withoutProgramName(title: string): string {
  const parts = title.split(/\s+·\s+/).filter((part) => !PROGRAM_PART.test(part.trim()));
  return parts.length > 0 ? parts.join(" · ") : title;
}
