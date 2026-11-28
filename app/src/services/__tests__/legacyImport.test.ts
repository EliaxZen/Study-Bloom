import { describe, expect, it } from "vitest";
import {
  importLegacyLocalStorageOnce,
  LEGACY_IMPORT_FLAG,
  type SqlDb,
} from "../db/legacyImport";
import { memoryStorage } from "./memoryStorage";

/** DB falso: COUNT por tabela configurável; app_settings real em memória. */
function fakeDb(counts: Record<string, number> = {}) {
  const settings = new Map<string, string>();
  const writes: { sql: string; bind: unknown[] }[] = [];
  const db = {
    select: async (sql: string, bind: unknown[] = []) => {
      if (sql.includes("app_settings")) {
        return [{ c: settings.has(String(bind[0])) ? 1 : 0 }];
      }
      const table = /FROM (\w+)/.exec(sql)?.[1] ?? "";
      return [{ c: counts[table] ?? 0 }];
    },
    execute: async (sql: string, bind: unknown[] = []) => {
      writes.push({ sql, bind });
      if (sql.includes("app_settings")) settings.set(String(bind[0]), String(bind[1]));
      return { rowsAffected: 1 };
    },
  } as unknown as SqlDb;
  const into = (table: string) => writes.filter((w) => w.sql.includes(`INTO ${table}`));
  return { db, settings, into };
}

const legacy = () =>
  memoryStorage({
    "study-bloom.tasks.v1": JSON.stringify([
      { id: "t1", title: "Lista", subjectId: "calc-1", status: "todo", tag: "Alta prioridade" },
      { id: "bad" },
    ]),
    "study-bloom-content-topics": JSON.stringify([
      { id: "tp1", subjectId: "calc-1", slug: "integrais", title: "I", tag: "", sortOrder: 0,
        blocks: [{ id: "b1", kind: "text", body: "oi", sortOrder: 0 }] },
      { id: "tp-dup", subjectId: "calc-1", slug: "integrais", title: "dup", blocks: [] },
    ]),
    "study-bloom-content-attachments": JSON.stringify({
      "calc-1:integrais": [{ id: "a1", name: "x.pdf", kind: "pdf", meta: "PDF" }],
    }),
    "study-bloom-theme-prefs": JSON.stringify({ presetId: "mint", hex: "#aaffcc", mode: "dark" }),
  });

describe("importLegacyLocalStorageOnce", () => {
  it("importa tudo quando as tabelas estão vazias e marca a flag", async () => {
    const { db, settings, into } = fakeDb();
    const storage = legacy();
    const imported = await importLegacyLocalStorageOnce(db, storage);

    expect(imported).toEqual(["tasks", "content", "attachments", "theme"]);
    expect(into("tasks")).toHaveLength(1); // linha inválida descartada
    expect(into("content_topics")).toHaveLength(1); // duplicata (subject, slug) ignorada
    expect(into("content_blocks")[0].bind.slice(0, 2)).toEqual(["b1", "tp1"]);
    expect(into("attachments")[0].bind.slice(0, 3)).toEqual(["a1", "calc-1:integrais", "calc-1"]);
    expect(JSON.parse(settings.get("theme.prefs")!).mode).toBe("dark");
    expect(settings.has(LEGACY_IMPORT_FLAG)).toBe(true);
    // localStorage intacto (rede de segurança)
    expect(storage.getItem("study-bloom.tasks.v1")).not.toBeNull();
  });

  it("não sobrescreve tabelas que já têm dados", async () => {
    const { db, into } = fakeDb({ tasks: 3, content_topics: 1, attachments: 2 });
    const imported = await importLegacyLocalStorageOnce(db, legacy());
    expect(imported).toEqual(["theme"]);
    expect(into("tasks")).toHaveLength(0);
    expect(into("content_topics")).toHaveLength(0);
    expect(into("attachments")).toHaveLength(0);
  });

  it("é idempotente: a 2ª chamada não grava nada", async () => {
    const fake = fakeDb();
    await importLegacyLocalStorageOnce(fake.db, legacy());
    const before = fake.into("tasks").length;
    expect(await importLegacyLocalStorageOnce(fake.db, legacy())).toBeNull();
    expect(fake.into("tasks")).toHaveLength(before);
  });

  it("sem dados legados só marca a flag", async () => {
    const { db, settings, into } = fakeDb();
    expect(await importLegacyLocalStorageOnce(db, memoryStorage())).toEqual([]);
    expect(into("tasks")).toHaveLength(0);
    expect(settings.has(LEGACY_IMPORT_FLAG)).toBe(true);
  });
});
