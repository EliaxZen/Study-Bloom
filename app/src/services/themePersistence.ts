/**
 * Persistência de tema (accent + mode)
 * ------------------------------------
 * Tauri: SQLite app_settings["theme.prefs"] (fonte de verdade).
 * Browser: localStorage. Em ambos, localStorage também é cache síncrono
 * de boot (peekThemePrefs) para não piscar o tema errado.
 */

import {
  DEFAULT_ACCENT_HEX,
  DEFAULT_ACCENT_PRESET_ID,
  isAccentPresetId,
  type AccentPresetId,
} from "../lib/themeAccent";
import { execute, isTauriRuntime, query } from "./database";

export type ThemeMode = "light" | "dark" | "system";

export type ThemePrefs = {
  presetId: AccentPresetId;
  hex: string;
  mode: ThemeMode;
};

export const THEME_SETTINGS_KEY = "theme.prefs";
export const THEME_STORAGE_KEY = "study-bloom-theme-prefs";
export const UPSERT_SETTING_SQL = `INSERT INTO app_settings (key, value) VALUES ($1, $2)
  ON CONFLICT(key) DO UPDATE SET value = excluded.value`;

export const DEFAULT_THEME_PREFS: ThemePrefs = {
  presetId: DEFAULT_ACCENT_PRESET_ID,
  hex: DEFAULT_ACCENT_HEX,
  mode: "system",
};

function isThemeMode(value: unknown): value is ThemeMode {
  return value === "light" || value === "dark" || value === "system";
}

export function normalizeThemePrefs(raw: unknown): ThemePrefs {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_THEME_PREFS };
  const obj = raw as Record<string, unknown>;
  const presetId = isAccentPresetId(obj.presetId)
    ? obj.presetId
    : DEFAULT_ACCENT_PRESET_ID;
  return {
    presetId,
    hex: typeof obj.hex === "string" ? obj.hex : DEFAULT_ACCENT_HEX,
    mode: isThemeMode(obj.mode) ? obj.mode : "system",
  };
}

function readLocalCache(): ThemePrefs | null {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return null;
    return normalizeThemePrefs(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeLocalCache(prefs: ThemePrefs): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore */
  }
}

/** Leitura síncrona do cache — pinta o tema certo antes do SQLite responder. */
export function peekThemePrefs(): ThemePrefs {
  return readLocalCache() ?? { ...DEFAULT_THEME_PREFS };
}

export async function loadThemePrefs(): Promise<ThemePrefs> {
  if (isTauriRuntime()) {
    try {
      const rows = await query<{ value: string }>(
        "SELECT value FROM app_settings WHERE key = $1 LIMIT 1",
        [THEME_SETTINGS_KEY],
      );
      if (rows[0]?.value) {
        const prefs = normalizeThemePrefs(JSON.parse(rows[0].value));
        writeLocalCache(prefs);
        return prefs;
      }
    } catch (err) {
      console.warn("[theme] leitura SQLite falhou:", err);
    }
  }
  return readLocalCache() ?? { ...DEFAULT_THEME_PREFS };
}

export async function saveThemePrefs(prefs: ThemePrefs): Promise<void> {
  const normalized = normalizeThemePrefs(prefs);
  writeLocalCache(normalized);
  if (!isTauriRuntime()) return;
  try {
    await execute(UPSERT_SETTING_SQL, [
      THEME_SETTINGS_KEY,
      JSON.stringify(normalized),
    ]);
  } catch (err) {
    console.warn("[theme] gravação SQLite falhou:", err);
  }
}
