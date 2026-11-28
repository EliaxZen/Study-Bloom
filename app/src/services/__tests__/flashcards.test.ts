import { describe, expect, it } from "vitest";
import { applySrs } from "../flashcards";
import type { Flashcard } from "../../types";

const TODAY = "2026-11-10";
const card = (patch: Partial<Flashcard> = {}): Flashcard => ({
  id: "c1",
  deckId: "d1",
  question: "q",
  answer: "a",
  nextReviewAt: TODAY,
  easeFactor: 2.5,
  intervalDays: 0,
  repetitions: 0,
  ...patch,
});

describe("applySrs", () => {
  it("good: 1 → 3 → intervalo × ease", () => {
    const r1 = applySrs(card(), "good", TODAY);
    expect([r1.intervalDays, r1.repetitions, r1.nextReviewAt]).toEqual([1, 1, "2026-11-11"]);
    const r2 = applySrs(r1, "good", TODAY);
    expect([r2.intervalDays, r2.nextReviewAt]).toEqual([3, "2026-11-13"]);
    const r3 = applySrs(r2, "good", TODAY);
    expect(r3.intervalDays).toBe(8); // round(3 × 2.5)
    expect(r3.easeFactor).toBe(2.5);
  });

  it("again: zera repetições, continua due hoje, ease −0.2", () => {
    const r = applySrs(card({ repetitions: 4, intervalDays: 20 }), "again", TODAY);
    expect([r.repetitions, r.intervalDays, r.nextReviewAt, r.easeFactor]).toEqual([
      0, 0, TODAY, 2.3,
    ]);
  });

  it("hard: ×1.2 (mín. 1) e ease −0.15", () => {
    expect(applySrs(card(), "hard", TODAY).intervalDays).toBe(1);
    const r = applySrs(card({ repetitions: 2, intervalDays: 10 }), "hard", TODAY);
    expect([r.intervalDays, r.easeFactor]).toEqual([12, 2.35]);
  });

  it("ease nunca fica abaixo de 1.3", () => {
    expect(applySrs(card({ easeFactor: 1.35 }), "again", TODAY).easeFactor).toBe(1.3);
  });

  it("vira o mês corretamente", () => {
    expect(applySrs(card(), "good", "2026-11-30").nextReviewAt).toBe("2026-12-01");
  });
});
