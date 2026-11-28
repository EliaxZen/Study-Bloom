import { describe, expect, it } from "vitest";
import { isDueToday, isOverdue } from "../../lib/dueDates";

// Meio-dia local para o "agora" — classificação é por dia civil
const now = new Date(2026, 10, 28, 12, 0, 0);

describe("isOverdue / isDueToday", () => {
  it("vence hoje não é atrasado", () => {
    expect(isOverdue("2026-11-28", false, now)).toBe(false);
    expect(isDueToday("2026-11-28", now)).toBe(true);
    // Horário já passado hoje continua "hoje", não atrasado
    expect(isOverdue("2026-11-28T08:00:00", false, now)).toBe(false);
  });

  it("ontem é atrasado", () => {
    expect(isOverdue("2026-11-27", false, now)).toBe(true);
    expect(isOverdue("2026-11-27T23:59:00", false, now)).toBe(true);
    expect(isDueToday("2026-11-27", now)).toBe(false);
  });

  it("concluído nunca é atrasado", () => {
    expect(isOverdue("2020-01-01", true, now)).toBe(false);
  });

  it("sem data / inválida / futuro → não atrasado", () => {
    expect(isOverdue(undefined, false, now)).toBe(false);
    expect(isOverdue("lixo", false, now)).toBe(false);
    expect(isOverdue("2026-11-29", false, now)).toBe(false);
    expect(isDueToday(null, now)).toBe(false);
  });
});
