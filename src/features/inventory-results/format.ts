/** Envanter puanı bir ondalıkla (kişi sayfası ve mentor ekranıyla aynı): 2,3 · boşsa "—". */
export function formatOne(value: number | null): string {
  return value === null ? "—" : (Math.round((value + Number.EPSILON) * 10) / 10).toFixed(1).replace(".", ",");
}
