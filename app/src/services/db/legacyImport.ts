/**
 * Import único localStorage → SQLite (primeiro boot Tauri com schema v2).
 * Por tipo: só importa se a chave existir e a tabela SQLite estiver vazia.
 * Nunca apaga o localStorage — fica como rede de segurança.
 */

import type Database from "@tauri-apps/plugin-sql";
import {
  attachmentToParams,
  blockToParams,
  CONTENT_TOPICS_STORAGE_KEY,
  STORAGE_ATTACHMENTS,
  topicToParams,
  UPSERT_ATTACHMENT_SQL,
  UPSERT_BLOCK_SQL,
  UPSERT_TOPIC_SQL,
  type ContentAttachment,
  type ContentBlock,
} from "../content";
import {
  parseStoredTasks,
  TASKS_STORAGE_KEY,
  taskToParams,
  UPSERT_TASK_SQL,
} from "../tasks";
import {
  normalizeThemePrefs,
  THEME_SETTINGS_KEY,
  THEME_STORAGE_KEY,
  UPSERT_SETTING_SQL,
} from "../themePersistence";

export const LEGACY_IMPORT_FLAG = "legacy_import_v2";

export type SqlDb = Pick<Database, "select" | "execute">;
type GetItem = (key: string) => string | null;

async function count(db: SqlDb, sql: string, bind: unknown[] = []) {
  const rows = await db.select<{ c: number }[]>(sql, bind);
  return Number(rows[0]?.c ?? 0);
}

function readJson(getItem: GetItem, key: string): unknown {
  const raw = getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

const str = (v: unknown, fallback = "") => (typeof v === "string" ? v : fallback);

/**
 * Copia um dump estilo localStorage para tabelas SQLite vazias.
 * Também usado pelo import de backup web no Tauri. Retorna os tipos importados.
 */
export async function importLocalStorageData(
  db: SqlDb,
  getItem: GetItem,
): Promise<string[]> {
  const imported: string[] = [];

  const tasks = parseStoredTasks(getItem(TASKS_STORAGE_KEY));
  if (tasks && (await count(db, "SELECT COUNT(*) AS c FROM tasks")) === 0) {
    for (const [i, task] of tasks.entries()) {
      await db.execute(UPSERT_TASK_SQL, taskToParams(task, i));
    }
    imported.push("tasks");
  }

  const topics = readJson(getItem, CONTENT_TOPICS_STORAGE_KEY);
  if (
    Array.isArray(topics) &&
    topics.length > 0 &&
    (await count(db, "SELECT COUNT(*) AS c FROM content_topics")) === 0
  ) {
    const seen = new Set<string>();
    for (const raw of topics as Record<string, unknown>[]) {
      if (!raw || typeof raw.id !== "string") continue;
      const subjectId = str(raw.subjectId);
      const slug = str(raw.slug);
      // UNIQUE(subject_id, slug) — duplicata abortaria o boot.
      if (!subjectId || !slug || seen.has(`${subjectId}:${slug}`)) continue;
      seen.add(`${subjectId}:${slug}`);
      const blocks = (Array.isArray(raw.blocks) ? raw.blocks : []).filter(
        (b): b is Record<string, unknown> => !!b && typeof b.id === "string",
      );
      await db.execute(
        UPSERT_TOPIC_SQL,
        topicToParams({
          id: raw.id,
          subjectId,
          slug,
          title: str(raw.title, slug),
          tag: str(raw.tag),
          sortOrder: Number(raw.sortOrder) || 0,
          blocks: [],
        }),
      );
      for (const [i, b] of blocks.entries()) {
        const block = {
          id: b.id,
          kind: str(b.kind, "text"),
          body: str(b.body),
          sortOrder: typeof b.sortOrder === "number" ? b.sortOrder : i,
        } as ContentBlock;
        await db.execute(UPSERT_BLOCK_SQL, blockToParams(raw.id, block));
      }
    }
    imported.push("content");
  }

  const attachments = readJson(getItem, STORAGE_ATTACHMENTS);
  if (
    attachments &&
    typeof attachments === "object" &&
    !Array.isArray(attachments) &&
    (await count(db, "SELECT COUNT(*) AS c FROM attachments")) === 0
  ) {
    for (const [topicKey, list] of Object.entries(attachments)) {
      if (!Array.isArray(list)) continue;
      for (const [i, a] of (list as ContentAttachment[]).entries()) {
        if (!a || typeof a.id !== "string" || typeof a.name !== "string") {
          continue;
        }
        await db.execute(
          UPSERT_ATTACHMENT_SQL,
          attachmentToParams(topicKey, { ...a, kind: a.kind ?? "pdf" }, i),
        );
      }
    }
    imported.push("attachments");
  }

  const theme = readJson(getItem, THEME_STORAGE_KEY);
  if (
    theme &&
    (await count(db, "SELECT COUNT(*) AS c FROM app_settings WHERE key = $1", [
      THEME_SETTINGS_KEY,
    ])) === 0
  ) {
    await db.execute(UPSERT_SETTING_SQL, [
      THEME_SETTINGS_KEY,
      JSON.stringify(normalizeThemePrefs(theme)),
    ]);
    imported.push("theme");
  }

  return imported;
}

/** Roda uma vez por banco (flag em app_settings). null = já feito antes. */
export async function importLegacyLocalStorageOnce(
  db: SqlDb,
  storage: Pick<Storage, "getItem"> | undefined,
): Promise<string[] | null> {
  const done = await count(
    db,
    "SELECT COUNT(*) AS c FROM app_settings WHERE key = $1",
    [LEGACY_IMPORT_FLAG],
  );
  if (done > 0) return null;

  const imported = storage
    ? await importLocalStorageData(db, (key) => storage.getItem(key))
    : [];
  await db.execute(UPSERT_SETTING_SQL, [
    LEGACY_IMPORT_FLAG,
    JSON.stringify({ at: new Date().toISOString(), imported }),
  ]);
  if (imported.length > 0) {
    console.info("[Study Bloom] Import localStorage → SQLite:", imported);
  }
  return imported;
}
