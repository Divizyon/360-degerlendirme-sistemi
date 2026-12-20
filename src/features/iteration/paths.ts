// Where the semester pages live. The list is the period list (/donemler);
// `?donem=<id>` opens it on the new semester.
export const ITERATION_LIST_PATH = "/donemler";
export const NEW_ITERATION_PATH = "/donemler/yeni-donem";
export const ITERATION_PARAM = "donem";

export function iterationListHref(iterationId: number): string {
  return `${ITERATION_LIST_PATH}?${ITERATION_PARAM}=${iterationId}`;
}
