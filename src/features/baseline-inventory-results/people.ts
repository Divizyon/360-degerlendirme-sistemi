// Pure helpers for the person list and picker. Kept out of the "use client"
// picker file so Server Components (inventory-results-view.tsx) can call them:
// a function exported from a client file is only a client reference there.

/** "Ada Yıldız" -> "AY" */
export function personInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toLocaleUpperCase("tr"))
    .join("");
}

/** People whose name contains the text (Turkish case-insensitive). */
export function filterPeople<T extends { name: string }>(people: readonly T[], query: string): T[] {
  const needle = query.trim().toLocaleLowerCase("tr");
  if (!needle) return [...people];
  return people.filter((person) => person.name.toLocaleLowerCase("tr").includes(needle));
}
