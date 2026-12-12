// Sorunlu aktarım satırını düzeltmenin aktarıma özgü parçaları (US 2.4.4, T2.4.4-1).
// Ortak akış (src/lib/import/fix-row.ts) satırı yeniden doğrular, sahiplenir ve denetim kaydı yazar;
// burada her aktarım kendi sütunlarını, şemasını, ek kontrolünü (classify) ve yazıcısını (apply) verir.
// Kurallar aktarımın kendi kayıt adımıyla aynıdır (akran: savePeerUpload, envanter: saveInventoryUpload).
//
// Düzeltme hiçbir kaydın üzerine yazmaz ("atla" seçimi): kişinin değerlendirmesi zaten kayıtlıysa
// satır uyarıyla reddedilir, mükerrer kayıt oluşmaz (AC3).
//
// Normal client (kullanıcının oturumu); admin client yok.
import "server-only";

import { loadInventoryContext } from "@/features/baseline-inventory-import/load-context";
import {
  inventoryRowIssues,
  inventorySpec,
  periodBlockMessage as inventoryBlockMessage,
} from "@/features/baseline-inventory-import/process";
import { InventorySaveError, toImportResponseRows } from "@/features/baseline-inventory-import/save";
import {
  ensureInventoryAssignments,
  importInventoryResponses,
} from "@/features/baseline-inventory-import/save-supabase";
import { EMAIL_COLUMN, type InventoryKind, type InventoryRow } from "@/features/baseline-inventory-import/schemas";
import { loadPeerContext } from "@/features/peer-import/load-context";
import { peerRowIssues, peerSpec, periodBlockMessage as peerBlockMessage } from "@/features/peer-import/process";
import { PeerSaveError, toPeerResponseRows } from "@/features/peer-import/save";
import { ensurePeerAssignments } from "@/features/peer-import/save-supabase";
import { type PeerRow, RATEE_COLUMN, RATER_COLUMN } from "@/features/peer-import/schemas";
import type { ServerClient } from "@/lib/auth/guard";
import type { FixRowOptions, FixRowResult } from "@/lib/import/fix-row";
import { fixImportRow } from "@/lib/import/fix-row-supabase";
import type { ParticipantRef } from "@/lib/import/rules";

import type { FixFormSpec } from "./form-columns";

/** Satırı düzeltilebilen aktarım türleri. */
export const FIXABLE_IMPORT_KINDS = ["peer_import", "baseline_inventory", "end_inventory"] as const;
export type FixableImportKind = (typeof FIXABLE_IMPORT_KINDS)[number];

export function isFixableImportKind(kind: string): kind is FixableImportKind {
  return (FIXABLE_IMPORT_KINDS as readonly string[]).includes(kind);
}

export type FixSpec = {
  form: FixFormSpec;
  /** Satırı düzeltir; geçerliyse aktarımın kendi kuralıyla yazar. */
  fix(input: unknown, actorId: string): Promise<FixRowResult>;
  /** Başarılı düzeltmelerde cevabı yazılan katılımcılar (sonuçları yeniden hesaplanır, AC2). */
  touchedParticipantIds(): string[];
};

/** Kullanıcıya olduğu gibi gösterilebilen kayıt hatası (ör. dönem taslak değil). */
export function isUserFacingSaveError(error: unknown): error is Error {
  return error instanceof PeerSaveError || error instanceof InventorySaveError;
}

function personOptions(participants: readonly ParticipantRef[]) {
  return [...participants]
    .sort((a, b) => a.email.localeCompare(b.email, "tr"))
    .map((participant) => ({ value: participant.email, label: participant.email }));
}

function headersOf(columns: Record<string, { header: string }>) {
  return Object.values(columns).map((column) => column.header);
}

async function peerFixSpec(supabase: ServerClient, periodId: string): Promise<FixSpec | null> {
  const context = await loadPeerContext(supabase, periodId);
  if (context === null) return null;
  const spec = peerSpec(context);
  const touched: string[] = [];

  const options: FixRowOptions<string, PeerRow> = {
    kind: "peer_import",
    columns: spec.columns,
    schema: spec.schema,
    async classify(valid) {
      const { errors, warnings } = peerRowIssues(valid, context, "skip");
      return [...errors, ...warnings];
    },
    async apply(row) {
      const blocked = peerBlockMessage(context, [row]);
      if (blocked !== null) throw new PeerSaveError(blocked);
      const pair = { rowNumber: row.rowNumber, raterId: row.data.raterId, rateeId: row.data.rateeId };
      const assignments = await ensurePeerAssignments(supabase, { id: periodId, status: context.period.status }, [pair]);
      const rows = toPeerResponseRows([row], context.items, context.questions, assignments);
      await importInventoryResponses(supabase, rows, false);
      touched.push(row.data.rateeId);
    },
  };

  return {
    form: {
      headers: headersOf(spec.columns),
      personHeaders: [RATEE_COLUMN.header, RATER_COLUMN.header],
      personOptions: personOptions(context.participants),
    },
    fix: (input, actorId) => fixImportRow(supabase, input, options, actorId),
    touchedParticipantIds: () => [...new Set(touched)],
  };
}

async function inventoryFixSpec(
  supabase: ServerClient,
  kind: InventoryKind,
  periodId: string,
): Promise<FixSpec | null> {
  const context = await loadInventoryContext(supabase, kind);
  // Envanter tek dönemlidir; aktarım başka bir döneme aitse kuralları uymaz.
  if (context.periodId !== periodId) return null;
  const spec = inventorySpec(context);
  const touched: string[] = [];

  const options: FixRowOptions<string, InventoryRow> = {
    kind,
    columns: spec.columns,
    schema: spec.schema,
    async classify(valid) {
      const { errors, warnings } = inventoryRowIssues(valid, context, "skip");
      return [...errors, ...warnings];
    },
    async apply(row) {
      const participantId = row.data.participantId;
      const blocked = inventoryBlockMessage(context, [participantId]);
      if (blocked !== null) throw new InventorySaveError(blocked);
      const assignments = await ensureInventoryAssignments(
        supabase,
        { id: periodId, status: context.periodStatus },
        [participantId],
      );
      const rows = toImportResponseRows([row], context.items, context.questions, assignments);
      await importInventoryResponses(supabase, rows, false);
      touched.push(participantId);
    },
  };

  return {
    form: {
      headers: headersOf(spec.columns),
      personHeaders: [EMAIL_COLUMN.header],
      personOptions: personOptions(context.participants),
    },
    fix: (input, actorId) => fixImportRow(supabase, input, options, actorId),
    touchedParticipantIds: () => [...new Set(touched)],
  };
}

/** Aktarımın türüne göre düzeltme kuralları; aktarımın dönemi bulunamazsa null. */
export function loadFixSpec(
  supabase: ServerClient,
  importRecord: { kind: FixableImportKind; periodId: string },
): Promise<FixSpec | null> {
  return importRecord.kind === "peer_import"
    ? peerFixSpec(supabase, importRecord.periodId)
    : inventoryFixSpec(supabase, importRecord.kind, importRecord.periodId);
}
