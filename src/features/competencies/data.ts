// Connects competency rules (competencies.ts) to Supabase.
// Uses the server client with the user's session so RLS applies (no admin client).
import "server-only";

import { connection } from "next/server";
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";
import { requirePermission, type ServerClient } from "@/lib/auth/guard";

import {
  loadCompetencies,
  type Authorize,
  type CompetencyNameRow,
  type CreateCompetencyDeps,
  type LoadCompetenciesDeps,
  type ToggleCompetencyDeps,
  type UpdateCompetencyDeps,
} from "./competencies";
import { COMPETENCY_TYPES, type CompetencyItem } from "./schemas";

const COMPETENCIES_RESOURCE = "competencies";
const COMPETENCY_COLUMNS = "id, name, type, description, is_active";

type Action = "read" | "create" | "update";

/** Reads all competencies for the management dialog. Caller sits inside <Suspense>. */
export async function getCompetencies(): Promise<ActionResult<CompetencyItem[]>> {
  await connection();
  return loadCompetencies(createReadDeps());
}

function createSession(action: Action) {
  let client: ServerClient | undefined;

  const authorize: Authorize = async () => {
    const auth = await requirePermission(COMPETENCIES_RESOURCE, action);
    if (!auth.ok) return { ok: false, message: auth.message };
    client = auth.supabase;
    return { ok: true, userId: auth.user.id };
  };

  const deg360 = () => {
    if (!client) throw new Error("Competency query before the permission check");
    return client.schema("deg360");
  };

  return { authorize, deg360 };
}

type Deg360 = ReturnType<ReturnType<typeof createSession>["deg360"]>;

async function listCompetencyNames(deg360: Deg360): Promise<CompetencyNameRow[]> {
  const { data, error } = await deg360.from("competencies").select("id, name");
  if (error) throw new Error(`Could not read competency names: ${error.message}`);
  return z.array(z.object({ id: z.string(), name: z.string() })).parse(data);
}

function createReadDeps(): LoadCompetenciesDeps {
  const { authorize, deg360 } = createSession("read");

  return {
    authorize,
    async listCompetencies() {
      const { data, error } = await deg360().from("competencies").select(COMPETENCY_COLUMNS);
      if (error) throw new Error(`Could not read competencies: ${error.message}`);
      return z.array(competencyRowSchema).parse(data);
    },
    logError: (error) => console.error("[getCompetencies]", error),
  };
}

export function createCreateCompetencyDeps(): CreateCompetencyDeps {
  const { authorize, deg360 } = createSession("create");

  return {
    authorize,
    listCompetencyNames: () => listCompetencyNames(deg360()),
    async insertCompetency(values) {
      const { data, error } = await deg360()
        .from("competencies")
        .insert({ ...values, is_active: true })
        .select(COMPETENCY_COLUMNS)
        .single();
      if (error) {
        throw Object.assign(new Error(`Could not create competency: ${error.message}`), {
          code: error.code,
        });
      }
      return competencyRowSchema.parse(data);
    },
    logError: (error) => console.error("[createCompetencyAction]", error),
  };
}

export function createUpdateCompetencyDeps(): UpdateCompetencyDeps {
  const { authorize, deg360 } = createSession("update");

  return {
    authorize,
    listCompetencyNames: () => listCompetencyNames(deg360()),
    async updateCompetency(id, values) {
      const { data, error } = await deg360()
        .from("competencies")
        .update(values)
        .eq("id", id)
        .select(COMPETENCY_COLUMNS)
        .maybeSingle();
      if (error) {
        throw Object.assign(new Error(`Could not update competency: ${error.message}`), {
          code: error.code,
        });
      }
      return data === null ? null : competencyRowSchema.parse(data);
    },
    logError: (error) => console.error("[updateCompetencyAction]", error),
  };
}

export function createToggleCompetencyDeps(): ToggleCompetencyDeps {
  const { authorize, deg360 } = createSession("update");

  return {
    authorize,
    async setActive(id, isActive) {
      const { data, error } = await deg360()
        .from("competencies")
        .update({ is_active: isActive })
        .eq("id", id)
        .select(COMPETENCY_COLUMNS)
        .maybeSingle();
      if (error) throw new Error(`Could not toggle competency status: ${error.message}`);
      return data === null ? null : competencyRowSchema.parse(data);
    },
    logError: (error) => console.error("[setCompetencyActiveAction]", error),
  };
}

const competencyRowSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    type: z.enum(COMPETENCY_TYPES),
    description: z.string().nullable(),
    is_active: z.boolean(),
  })
  .transform(
    (row): CompetencyItem => ({
      id: row.id,
      name: row.name,
      type: row.type,
      description: row.description,
      isActive: row.is_active,
    }),
  );
