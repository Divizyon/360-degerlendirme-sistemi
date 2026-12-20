import { describe, expect, it, vi } from "vitest";

import {
  COMPETENCY_MESSAGES,
  createCompetency,
  loadCompetencies,
  setCompetencyActive,
  sortCompetencies,
  updateCompetency,
} from "./competencies";
import type { CompetencyItem } from "./schemas";

const allow = async () => ({ ok: true as const, userId: "u-1" });
const deny = async () => ({ ok: false as const, message: "Yetkiniz yok." });

const ID_1 = "11111111-1111-4111-8111-111111111111";
const ID_2 = "22222222-2222-4222-8222-222222222222";
const ID_3 = "33333333-3333-4333-8333-333333333333";

const SAMPLE: CompetencyItem[] = [
  { id: ID_1, name: "Zaman yönetimi", type: "common", description: null, isActive: false },
  { id: ID_2, name: "İletişim", type: "common", description: "Açık iletişim", isActive: true },
  { id: ID_3, name: "Analitik düşünme", type: "domain_specific", description: null, isActive: true },
];

describe("sortCompetencies", () => {
  it("lists active competencies first, then sorts alphabetically in Turkish", () => {
    expect(sortCompetencies(SAMPLE).map((item) => item.name)).toEqual([
      "Analitik düşünme",
      "İletişim",
      "Zaman yönetimi",
    ]);
  });
});

describe("loadCompetencies", () => {
  it("returns denial message when unauthorized without querying", async () => {
    const listCompetencies = vi.fn(async () => SAMPLE);
    const result = await loadCompetencies({ authorize: deny, listCompetencies });
    expect(result).toEqual({ ok: false, message: "Yetkiniz yok." });
    expect(listCompetencies).not.toHaveBeenCalled();
  });

  it("returns sorted competencies", async () => {
    const result = await loadCompetencies({ authorize: allow, listCompetencies: async () => SAMPLE });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.map((item) => item.id)).toEqual([ID_3, ID_2, ID_1]);
    }
  });

  it("returns generic load failure message on unexpected error", async () => {
    const logError = vi.fn();
    const result = await loadCompetencies({
      authorize: allow,
      listCompetencies: async () => {
        throw new Error("boom");
      },
      logError,
    });
    expect(result).toEqual({ ok: false, message: COMPETENCY_MESSAGES.loadFailed });
    expect(logError).toHaveBeenCalledOnce();
  });
});

describe("createCompetency", () => {
  it("denies unauthorized callers before inserting", async () => {
    const insertCompetency = vi.fn();
    const result = await createCompetency(
      { name: "İş birliği", type: "common", description: "" },
      { authorize: deny, listCompetencyNames: async () => [], insertCompetency },
    );
    expect(result).toEqual({ ok: false, message: "Yetkiniz yok." });
    expect(insertCompetency).not.toHaveBeenCalled();
  });

  it("returns fieldErrors for invalid input", async () => {
    const insertCompetency = vi.fn();
    const result = await createCompetency(
      { name: " ", type: "common", description: "" },
      { authorize: allow, listCompetencyNames: async () => [], insertCompetency },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toBe(COMPETENCY_MESSAGES.invalidForm);
      expect(result.fieldErrors?.name).toEqual(["Yetkinlik adı zorunludur."]);
    }
    expect(insertCompetency).not.toHaveBeenCalled();
  });

  it("rejects duplicate names case-insensitively in Turkish", async () => {
    const insertCompetency = vi.fn();
    const result = await createCompetency(
      { name: "iletişim", type: "common", description: "" },
      {
        authorize: allow,
        listCompetencyNames: async () => [{ id: ID_2, name: "İletişim" }],
        insertCompetency,
      },
    );
    expect(result).toEqual({
      ok: false,
      message: COMPETENCY_MESSAGES.duplicateName,
      fieldErrors: { name: [COMPETENCY_MESSAGES.duplicateName] },
    });
    expect(insertCompetency).not.toHaveBeenCalled();
  });

  it("maps Postgres 23505 unique violation to duplicateName", async () => {
    const result = await createCompetency(
      { name: "Yeni yetkinlik", type: "domain_specific", description: "" },
      {
        authorize: allow,
        listCompetencyNames: async () => [],
        insertCompetency: async () => {
          throw Object.assign(new Error("duplicate key"), { code: "23505" });
        },
      },
    );
    expect(result).toEqual({
      ok: false,
      message: COMPETENCY_MESSAGES.duplicateName,
      fieldErrors: { name: [COMPETENCY_MESSAGES.duplicateName] },
    });
  });

  it("creates competency with null description when blank", async () => {
    const insertCompetency = vi.fn(async (values) => ({ id: ID_1, ...values, isActive: true }));
    const result = await createCompetency(
      { name: "  İnisiyatif  ", type: "common", description: "  " },
      { authorize: allow, listCompetencyNames: async () => [], insertCompetency },
    );
    expect(insertCompetency).toHaveBeenCalledWith({
      name: "İnisiyatif",
      type: "common",
      description: null,
    });
    expect(result.ok).toBe(true);
  });

  it("returns createFailed on unexpected error", async () => {
    const logError = vi.fn();
    const result = await createCompetency(
      { name: "Liderlik", type: "common", description: "" },
      {
        authorize: allow,
        listCompetencyNames: async () => [],
        insertCompetency: async () => {
          throw new Error("db down");
        },
        logError,
      },
    );
    expect(result).toEqual({ ok: false, message: COMPETENCY_MESSAGES.createFailed });
    expect(logError).toHaveBeenCalledOnce();
  });
});

describe("updateCompetency", () => {
  it("allows keeping the same competency name", async () => {
    const update = vi.fn(async (id, values) => ({ id, ...values, isActive: true }));
    const result = await updateCompetency(
      { id: ID_2, name: "İletişim", type: "domain_specific", description: "Güncel" },
      {
        authorize: allow,
        listCompetencyNames: async () => [{ id: ID_2, name: "İletişim" }],
        updateCompetency: update,
      },
    );
    expect(update).toHaveBeenCalledWith(ID_2, {
      name: "İletişim",
      type: "domain_specific",
      description: "Güncel",
    });
    expect(result.ok).toBe(true);
  });

  it("rejects renaming to another existing competency name", async () => {
    const update = vi.fn();
    const result = await updateCompetency(
      { id: ID_3, name: "iletişim", type: "domain_specific", description: "" },
      {
        authorize: allow,
        listCompetencyNames: async () => [
          { id: ID_2, name: "İletişim" },
          { id: ID_3, name: "Analitik düşünme" },
        ],
        updateCompetency: update,
      },
    );
    expect(result).toEqual({
      ok: false,
      message: COMPETENCY_MESSAGES.duplicateName,
      fieldErrors: { name: [COMPETENCY_MESSAGES.duplicateName] },
    });
    expect(update).not.toHaveBeenCalled();
  });

  it("returns notFound when update affects no rows", async () => {
    const result = await updateCompetency(
      { id: ID_2, name: "İletişim", type: "common", description: "" },
      {
        authorize: allow,
        listCompetencyNames: async () => [],
        updateCompetency: async () => null,
      },
    );
    expect(result).toEqual({ ok: false, message: COMPETENCY_MESSAGES.notFound });
  });

  it("maps Postgres 23505 to duplicateName on update", async () => {
    const result = await updateCompetency(
      { id: ID_2, name: "Çakışan", type: "common", description: "" },
      {
        authorize: allow,
        listCompetencyNames: async () => [],
        updateCompetency: async () => {
          throw Object.assign(new Error("duplicate"), { code: "23505" });
        },
      },
    );
    expect(result).toEqual({
      ok: false,
      message: COMPETENCY_MESSAGES.duplicateName,
      fieldErrors: { name: [COMPETENCY_MESSAGES.duplicateName] },
    });
  });

  it("returns updateFailed on unexpected error", async () => {
    const logError = vi.fn();
    const result = await updateCompetency(
      { id: ID_2, name: "İletişim", type: "common", description: "" },
      {
        authorize: allow,
        listCompetencyNames: async () => [],
        updateCompetency: async () => {
          throw new Error("boom");
        },
        logError,
      },
    );
    expect(result).toEqual({ ok: false, message: COMPETENCY_MESSAGES.updateFailed });
    expect(logError).toHaveBeenCalledOnce();
  });
});

describe("setCompetencyActive", () => {
  it("denies unauthorized callers", async () => {
    const setActive = vi.fn();
    const result = await setCompetencyActive(
      { id: ID_2, isActive: false },
      { authorize: deny, setActive },
    );
    expect(result).toEqual({ ok: false, message: "Yetkiniz yok." });
    expect(setActive).not.toHaveBeenCalled();
  });

  it("updates active state", async () => {
    const setActive = vi.fn(async (id, isActive) => ({ ...SAMPLE[1], id, isActive }));
    const result = await setCompetencyActive(
      { id: ID_2, isActive: false },
      { authorize: allow, setActive },
    );
    expect(setActive).toHaveBeenCalledWith(ID_2, false);
    expect(result.ok && result.data.isActive).toBe(false);
  });

  it("returns notFound when target row does not exist", async () => {
    const result = await setCompetencyActive(
      { id: ID_2, isActive: true },
      { authorize: allow, setActive: async () => null },
    );
    expect(result).toEqual({ ok: false, message: COMPETENCY_MESSAGES.notFound });
  });

  it("returns toggleFailed on unexpected error", async () => {
    const logError = vi.fn();
    const result = await setCompetencyActive(
      { id: ID_2, isActive: false },
      {
        authorize: allow,
        setActive: async () => {
          throw new Error("boom");
        },
        logError,
      },
    );
    expect(result).toEqual({ ok: false, message: COMPETENCY_MESSAGES.toggleFailed });
    expect(logError).toHaveBeenCalledOnce();
  });
});
