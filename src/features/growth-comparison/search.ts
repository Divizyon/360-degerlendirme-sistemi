// Name search with Turkish letters: "İ" and "i", "I" and "ı" are the same letter in either case.
export function matchesName(name: string, query: string): boolean {
  return name.toLocaleLowerCase("tr").includes(query.trim().toLocaleLowerCase("tr"));
}
