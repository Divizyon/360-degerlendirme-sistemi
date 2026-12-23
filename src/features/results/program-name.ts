// Period and notification titles without the program's name ("360° Değerlendirme · "): every screen is in
// that program, and the prefix cut the rest off (UI/UX review, 23 Ara). Pure; only the display changes.

/**
 * The title without its "360° Değerlendirme" part. Nothing else is dropped, so the full meaning stays;
 * a title that is only the program name is kept as it is.
 */
export function sprintChoiceLabel(title: string): string {
  const parts = title.split(/\s+·\s+/).filter((part) => !/^360\s*°?\s*değerlendirme$/i.test(part.trim()));
  return parts.join(" · ").trim() || title;
}
