// US 2.2.1 – akran aktarımında hangi satırın hangi göreve (assignment) yazılacağı.
// Saf fonksiyonlar; veritabanına bağlanmaz (bağlantı save-supabase.ts'de).
//
// Her satır bir akran görevidir (rater_type = teammate).
// - Değerlendireni belli satır: dönem + değerlendiren + değerlendirilen için tek görev
//   vardır (assignments_unique). Yoksa açılır, varsa o kullanılır.
// - Anonim satır (değerlendiren boş): her satıra ayrı görev açılır (rater_id boş).
//   Anonim görevler birbirinden ayırt edilemez; bu yüzden yalnızca cevapsız ("pending")
//   olanlar kullanılır. import_responses yazdığı görevi "completed" yapar. Yarıda kalan
//   bir kayıttan kalan cevapsız anonim görev, sonraki denemede yeniden kullanılır;
//   böylece boş görevler birikmez.
export type PeerAssignment = {
  id: string;
  rater_id: string | null;
  ratee_id: string;
  status: string;
};

/** insert_assignments satırı. */
export type PeerAssignmentInput = {
  rater_id: string | null;
  ratee_id: string;
  rater_type: "teammate";
};

export type PeerPair = { rowNumber: number; raterId: string | null; rateeId: string };

const PENDING = "pending";

function pairKey(raterId: string, rateeId: string): string {
  return `${raterId}:${rateeId}`;
}

/** Değerlendirilen → kullanılabilecek anonim görevler (cevapsız), kimliğe göre sıralı. */
function anonymousPool(existing: readonly PeerAssignment[]): Map<string, string[]> {
  const pool = new Map<string, string[]>();
  for (const assignment of existing) {
    if (assignment.rater_id !== null || assignment.status !== PENDING) continue;
    const ids = pool.get(assignment.ratee_id) ?? [];
    ids.push(assignment.id);
    pool.set(assignment.ratee_id, ids);
  }
  for (const ids of pool.values()) ids.sort();
  return pool;
}

/** Değerlendirilen → bu satırlardaki anonim satır sayısı. */
function anonymousNeed(pairs: readonly PeerPair[]): Map<string, number> {
  const need = new Map<string, number>();
  for (const pair of pairs) {
    if (pair.raterId === null) need.set(pair.rateeId, (need.get(pair.rateeId) ?? 0) + 1);
  }
  return need;
}

/** Satırlar için açılması gereken görevler. Boş liste: hepsinin görevi var. */
export function missingPeerAssignments(
  pairs: readonly PeerPair[],
  existing: readonly PeerAssignment[],
): PeerAssignmentInput[] {
  const known = new Set(
    existing.flatMap((assignment) =>
      assignment.rater_id === null ? [] : [pairKey(assignment.rater_id, assignment.ratee_id)],
    ),
  );
  const missing: PeerAssignmentInput[] = [];

  for (const pair of pairs) {
    if (pair.raterId === null) continue;
    const key = pairKey(pair.raterId, pair.rateeId);
    if (known.has(key)) continue;
    known.add(key);
    missing.push({ rater_id: pair.raterId, ratee_id: pair.rateeId, rater_type: "teammate" });
  }

  const pool = anonymousPool(existing);
  for (const [rateeId, count] of anonymousNeed(pairs)) {
    const free = pool.get(rateeId)?.length ?? 0;
    for (let i = free; i < count; i += 1) {
      missing.push({ rater_id: null, ratee_id: rateeId, rater_type: "teammate" });
    }
  }
  return missing;
}

/**
 * Satır numarası → görev kimliği. Görevler açıldıktan sonra yeniden okunan listeyle
 * çağrılır; bir satırın görevi yoksa hata verir (hiçbir cevap yazılmaz).
 */
export function matchPeerAssignments(
  pairs: readonly PeerPair[],
  existing: readonly PeerAssignment[],
): Map<number, string> {
  const byPair = new Map<string, string>();
  for (const assignment of existing) {
    if (assignment.rater_id !== null) byPair.set(pairKey(assignment.rater_id, assignment.ratee_id), assignment.id);
  }
  const pool = anonymousPool(existing);
  const result = new Map<number, string>();

  for (const pair of pairs) {
    const id =
      pair.raterId === null ? pool.get(pair.rateeId)?.shift() : byPair.get(pairKey(pair.raterId, pair.rateeId));
    if (id === undefined) throw new Error(`Peer assignment is missing for row ${pair.rowNumber}.`);
    result.set(pair.rowNumber, id);
  }
  return result;
}
