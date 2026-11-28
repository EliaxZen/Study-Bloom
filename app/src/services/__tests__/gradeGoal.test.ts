import { describe, expect, it } from "vitest";
import { computeGradeGoal } from "../../lib/gradeGoal";

describe("computeGradeGoal", () => {
  it("já aprovado mesmo com 0 no restante", () => {
    // 10·70 = 700 ≥ 6·100
    expect(
      computeGradeGoal([
        { grade: 10, weight: 70 },
        { grade: null, weight: 30 },
      ]),
    ).toEqual({ status: "approved" });
  });

  it("caso normal com pesos diferentes (arredonda para cima)", () => {
    // (600 − 4·40) / 60 = 7,333… → 7,4
    expect(
      computeGradeGoal([
        { grade: 4, weight: 40 },
        { grade: undefined, weight: 60 },
      ]),
    ).toEqual({ status: "needed", needed: 7.4 });
  });

  it("impossível quando precisa mais que 10", () => {
    // (600 − 1·60) / 40 = 13,5
    expect(
      computeGradeGoal([
        { grade: 1, weight: 60 },
        { grade: null, weight: 40 },
      ]),
    ).toEqual({ status: "impossible", needed: 13.5 });
  });

  it("sem avaliações restantes", () => {
    expect(
      computeGradeGoal([
        { grade: 3, weight: 50 },
        { grade: 9, weight: 50 },
      ]),
    ).toEqual({ status: "none" });
    expect(computeGradeGoal([])).toEqual({ status: "none" });
  });

  it("sem notas ainda → precisa da própria média", () => {
    expect(
      computeGradeGoal([
        { grade: null, weight: 30 },
        { grade: null, weight: 70 },
      ]),
    ).toEqual({ status: "needed", needed: 6 });
  });
});
