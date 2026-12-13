// The shared import flow on Supabase (ADR-0012, CU-z8r3fe9xz3), with the signatures agreed
// with the inventory import (US 2.1.1) and the past peer import (US 2.2.1).
// Uses the caller's normal client (the user's session), so Storage and table RLS apply:
// uploading needs imports:create, reading needs imports:read. No admin client.
//
//   prepareImportUpload(supabase, { kind, fileName, sizeBytes })        → { path, token }
//   previewImport(supabase, path, spec, { kind, periodId })             → { check, alreadyImported }
//   saveImport(supabase, path, spec, { kind, periodId, fileName, classify? })
//                                                                       → { importId, valid, issues }
//   finishImport(supabase, importId, "done" | "failed")
import "server-only";

import type { ServerClient } from "@/lib/auth/guard";

import type { ImportSpec } from "./check-file";
import {
  finishImportWith,
  type ImportOptions,
  type ImportStore,
  prepareImportUploadWith,
  previewImportWith,
  type SaveImportOptions,
  saveImportWith,
} from "./import-flow";
import { IMPORT_BUCKET, type ImportUploadInput } from "./schemas";

function fail(action: string, error: { message: string }): never {
  throw new Error(`Import: could not ${action}: ${error.message}`);
}

export function supabaseImportStore(supabase: ServerClient): ImportStore {
  const deg360 = supabase.schema("deg360");
  const bucket = () => supabase.storage.from(IMPORT_BUCKET);

  return {
    async createUploadToken(path) {
      const { data, error } = await bucket().createSignedUploadUrl(path);
      if (error || !data) fail("create an upload URL", error ?? { message: "no data" });
      return data.token;
    },

    async download(path) {
      const { data, error } = await bucket().download(path);
      if (error || !data) fail("download the file", error ?? { message: "no data" });
      return new Uint8Array(await data.arrayBuffer());
    },

    async hasImported(kind, periodId, fileHash) {
      let query = deg360
        .from("imports")
        .select("id")
        .eq("kind", kind)
        .eq("file_hash", fileHash)
        .neq("status", "failed")
        .limit(1);
      query = periodId === null ? query.is("period_id", null) : query.eq("period_id", periodId);
      const { data, error } = await query;
      if (error) fail("check earlier imports", error);
      return data.length > 0;
    },

    async insertImport(row) {
      const { error } = await deg360.from("imports").insert(row);
      return error;
    },

    async insertImportRows(rows) {
      if (rows.length === 0) return [];
      const { data, error } = await deg360.from("import_rows").insert(rows).select("id, row_number");
      if (error) fail("save import rows", error);
      return data;
    },

    async setImportStatus(importId, status) {
      const { error } = await deg360.from("imports").update({ status }).eq("id", importId);
      if (error) fail("update the import status", error);
    },

    newId: () => crypto.randomUUID(),
  };
}

export function prepareImportUpload(supabase: ServerClient, input: ImportUploadInput) {
  return prepareImportUploadWith(supabaseImportStore(supabase), input);
}

export function previewImport<Key extends string, T>(
  supabase: ServerClient,
  path: string,
  spec: ImportSpec<Key, T>,
  options: ImportOptions,
) {
  return previewImportWith(supabaseImportStore(supabase), path, spec, options);
}

export function saveImport<Key extends string, T>(
  supabase: ServerClient,
  path: string,
  spec: ImportSpec<Key, T>,
  options: SaveImportOptions<T>,
) {
  return saveImportWith(supabaseImportStore(supabase), path, spec, options);
}

export function finishImport(supabase: ServerClient, importId: string, status: "done" | "failed") {
  return finishImportWith(supabaseImportStore(supabase), importId, status);
}
