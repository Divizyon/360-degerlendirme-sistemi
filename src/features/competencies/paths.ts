export const COMPETENCIES_PATH = "/yetkinlikler";
export const NEW_COMPETENCY_PATH = `${COMPETENCIES_PATH}/yeni`;

export function competencyDetailPath(id: string): string {
  return `${COMPETENCIES_PATH}/${id}`;
}

export function competencyEditPath(id: string): string {
  return `${competencyDetailPath(id)}/duzenle`;
}
