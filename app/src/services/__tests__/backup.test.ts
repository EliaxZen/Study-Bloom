import { describe, expect, it } from "vitest";
import { BACKUP_FORMAT, parseBackupJson } from "../backup";
import { SCHEMA_VERSION } from "../db/migrations";

const valid = {
  format: BACKUP_FORMAT,
  version: 1,
  exportedAt: "2026-11-01T00:00:00.000Z",
  schemaVersion: SCHEMA_VERSION,
  tables: { tasks: [{ id: "t1" }], settings: [{ key: "a", value: "b" }] },
};

describe("parseBackupJson", () => {
  it("aceita backup válido e normaliza settings → app_settings", () => {
    const parsed = parseBackupJson(JSON.stringify(valid));
    expect(parsed.tables.tasks).toHaveLength(1);
    expect(parsed.tables.app_settings).toEqual([{ key: "a", value: "b" }]);
    expect(parsed.tables.settings).toBeUndefined();
  });

  it("ignora BOM", () => {
    expect(parseBackupJson(`﻿${JSON.stringify(valid)}`).format).toBe(BACKUP_FORMAT);
  });

  it("rejeita JSON inválido e vazio", () => {
    expect(() => parseBackupJson("{nope")).toThrow("Arquivo JSON inválido.");
    expect(() => parseBackupJson("  ")).toThrow("Arquivo JSON vazio.");
    expect(() => parseBackupJson("[]")).toThrow("Backup não reconhecido");
    expect(() => parseBackupJson(JSON.stringify({ ...valid, format: "x" }))).toThrow(
      "Backup não reconhecido",
    );
  });

  it("rejeita schema ou arquivo mais novo que o app", () => {
    const newer = { ...valid, schemaVersion: SCHEMA_VERSION + 1 };
    expect(() => parseBackupJson(JSON.stringify(newer))).toThrow("versão mais nova");
    expect(() => parseBackupJson(JSON.stringify({ ...valid, version: 2 }))).toThrow(
      "versão mais nova",
    );
  });

  it("aceita backup v1 sem schemaVersion", () => {
    const { schemaVersion: _omit, ...old } = valid;
    expect(parseBackupJson(JSON.stringify(old)).schemaVersion).toBe(SCHEMA_VERSION);
  });
});
