/**
 * "Quanto preciso tirar": nota mínima (igual em todas as avaliações restantes)
 * para a média ponderada atingir a média de aprovação.
 */

/** Sem configuração no app → média 6,0 na escala 0–10. */
export const PASSING_AVERAGE = 6;
export const MAX_GRADE = 10;

export type AssessmentInput = { grade?: number | null; weight: number };

export type GradeGoal =
  | { status: "approved" }
  | { status: "needed"; needed: number }
  | { status: "impossible"; needed: number }
  | { status: "none" };

export function computeGradeGoal(
  assessments: AssessmentInput[],
  target = PASSING_AVERAGE,
  max = MAX_GRADE,
): GradeGoal {
  const weightOf = (a: AssessmentInput) =>
    Number.isFinite(a.weight) && a.weight > 0 ? a.weight : 0;
  // Todos os pesos zerados → pesos iguais (mesma regra de computeAverage)
  const allZero = assessments.every((a) => weightOf(a) === 0);

  let total = 0;
  let earned = 0;
  let remaining = 0;
  for (const a of assessments) {
    const w = allZero ? 1 : weightOf(a);
    total += w;
    if (a.grade === undefined || a.grade === null || !Number.isFinite(a.grade)) {
      remaining += w;
    } else {
      earned += a.grade * w;
    }
  }

  if (remaining <= 0) return { status: "none" };
  // (earned + x·remaining) / total ≥ target  →  x = (target·total − earned) / remaining
  const raw = (target * total - earned) / remaining;
  if (raw <= 0) return { status: "approved" };
  // Arredonda para cima (1 casa) para que tirar exatamente "needed" baste
  const needed = Math.ceil(raw * 10 - 1e-9) / 10;
  return needed > max
    ? { status: "impossible", needed }
    : { status: "needed", needed };
}
