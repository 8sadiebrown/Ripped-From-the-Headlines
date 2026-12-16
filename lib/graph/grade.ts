import {
  CONTROL_GAP,
  POINT_TOLERANCE,
  SHIFT_THRESHOLD,
  type GraphAnswer,
  type GraphSpec,
  classifyPpc,
  classifyShift,
  curveLabel,
  curvesFor,
  intersectionPoint,
  needsE2,
  originalEquilibrium,
  unconstrainedEquilibrium,
} from "./model";

export type Criterion = {
  id: string;
  ok: boolean;
  label: string;
  detail: string;
};

export type GradeResult = {
  criteria: Criterion[];
  earned: number;
  max: number;
  fraction: number;
};

function shiftDetail(name: string, want: "left" | "right", actual: "left" | "right" | "none"): string {
  if (actual === want) return `${name} shifts ${want}.`;
  if (actual === "none") return `${name} should shift ${want}. It is still on the original curve.`;
  return `${name} should shift ${want}. It was moved ${actual} instead.`;
}

export function gradeGraph(spec: GraphSpec, answer: GraphAnswer, points = 1): GradeResult {
  const criteria: Criterion[] = [];
  const expected = spec.expect.shifts ?? {};

  for (const curve of curvesFor(spec.type)) {
    const want = expected[curve];
    const actual = classifyShift(answer.shifts[curve] ?? 0);
    const name = curveLabel(spec, curve);
    if (want === "left" || want === "right") {
      criteria.push({
        id: `shift-${curve}`,
        ok: actual === want,
        label: `${name} shifts ${want}`,
        detail: shiftDetail(name, want, actual),
      });
    } else if (actual !== "none") {
      criteria.push({
        id: `still-${curve}`,
        ok: false,
        label: `${name} stays put`,
        detail: `${name} should stay put. It was shifted ${actual}.`,
      });
    }
  }

  // Controls are judged against the equilibrium of the curves the student
  // actually drew. Shift size is not fixed, so "above equilibrium" means
  // above the intersection on their diagram.
  const equilibrium = unconstrainedEquilibrium(spec.type, answer.shifts);

  if (spec.expect.floor && equilibrium) {
    const placed = answer.floor;
    const binding = placed != null && placed > equilibrium.y + CONTROL_GAP;
    const nonbinding = placed != null && placed < equilibrium.y - CONTROL_GAP;
    const wantBinding = spec.expect.floor === "binding";
    const ok = wantBinding ? binding : nonbinding;
    criteria.push({
      id: "floor",
      ok,
      label: wantBinding ? "Binding price floor" : "Nonbinding price floor",
      detail: ok
        ? wantBinding
          ? "The price floor is above equilibrium, so it binds."
          : "The price floor is below equilibrium, so it does not bind."
        : placed == null
          ? "Place a price floor on the diagram."
          : wantBinding
            ? "A binding price floor has to sit above the equilibrium price. This one would not change the market."
            : "A nonbinding price floor sits below the equilibrium price. This one does not.",
    });
  }

  if (spec.expect.ceiling && equilibrium) {
    const placed = answer.ceiling;
    const binding = placed != null && placed < equilibrium.y - CONTROL_GAP;
    const nonbinding = placed != null && placed > equilibrium.y + CONTROL_GAP;
    const wantBinding = spec.expect.ceiling === "binding";
    const ok = wantBinding ? binding : nonbinding;
    criteria.push({
      id: "ceiling",
      ok,
      label: wantBinding ? "Binding price ceiling" : "Nonbinding price ceiling",
      detail: ok
        ? wantBinding
          ? "The price ceiling is below equilibrium, so it binds."
          : "The price ceiling is above equilibrium, so it does not bind."
        : placed == null
          ? "Place a price ceiling on the diagram."
          : wantBinding
            ? "A binding price ceiling has to sit below the equilibrium price. This one would not change the market."
            : "A nonbinding price ceiling sits above the equilibrium price. This one does not.",
    });
  }

  if (spec.expect.quota && equilibrium) {
    const placed = answer.quota;
    const binding = placed != null && placed < equilibrium.x - CONTROL_GAP;
    const nonbinding = placed != null && placed > equilibrium.x + CONTROL_GAP;
    const wantBinding = spec.expect.quota === "binding";
    const ok = wantBinding ? binding : nonbinding;
    criteria.push({
      id: "quota",
      ok,
      label: wantBinding ? "Binding quota" : "Nonbinding quota",
      detail: ok
        ? wantBinding
          ? "The quota is left of equilibrium quantity, so it binds."
          : "The quota is to the right of equilibrium quantity, so it does not bind."
        : placed == null
          ? "Place a quota on the diagram."
          : wantBinding
            ? "A binding quota is a quantity limit to the left of equilibrium. This one would not reduce sales."
            : "A nonbinding quota sits to the right of equilibrium quantity. This one does not.",
    });
  }

  if (spec.expect.tax === "present") {
    const tax = answer.tax ?? 0;
    const ok = tax >= SHIFT_THRESHOLD;
    criteria.push({
      id: "tax",
      ok,
      label: "Tax or tariff wedge",
      detail: ok
        ? "The wedge opens a gap between the price buyers pay and the price sellers receive."
        : "Add a visible tax or tariff wedge between the price buyers pay and the price sellers receive.",
    });
  }

  if (spec.expect.markEquilibrium) {
    const original = originalEquilibrium(spec.type);
    const e1 = answer.e1;
    const e1ok = e1 != null && original != null && Math.hypot(e1.x - original.x, e1.y - original.y) <= POINT_TOLERANCE;
    criteria.push({
      id: "e1",
      ok: e1ok,
      label: "Original equilibrium E1",
      detail: e1ok
        ? "E1 is the original equilibrium, before the change."
        : e1 == null
          ? "Mark E1, the original equilibrium."
          : "E1 should sit where the curves crossed before the shift.",
    });
    if (needsE2(spec)) {
      const solutionShifts: GraphAnswer["shifts"] = {};
      for (const curve of curvesFor(spec.type)) {
        const want = expected[curve];
        if (want === "left") solutionShifts[curve] = -16;
        if (want === "right") solutionShifts[curve] = 16;
      }
      const target = intersectionPoint(spec.type, {
        ...answer,
        shifts: solutionShifts,
        tax: spec.expect.tax === "present" ? 12 : null,
        floor: null,
        ceiling: null,
        quota: null,
      });
      const e2 = answer.e2 ?? answer.point;
      const e2ok = e2 != null && target != null && Math.hypot(e2.x - target.x, e2.y - target.y) <= POINT_TOLERANCE;
      criteria.push({
        id: "e2",
        ok: e2ok,
        label: "New equilibrium E2",
        detail: e2ok
          ? "E2 is the new equilibrium after the shift."
          : e2 == null
            ? "Mark E2, the new equilibrium after the shift."
            : "E2 should sit on the new intersection. Its dotted lines are P2 and Q2.",
      });
    }
  }

  if (spec.expect.ppcPoint) {
    const placed = answer.point ? classifyPpc(answer.point, answer.shifts.ppc ?? 0) : "invalid";
    const ok = placed === spec.expect.ppcPoint;
    const want = spec.expect.ppcPoint;
    criteria.push({
      id: "ppc-point",
      ok,
      label: `Point ${want} the frontier`,
      detail: ok
        ? `The point is ${want} the production possibilities frontier.`
        : answer.point == null
          ? `Place a point ${want} the frontier.`
          : `That point reads as ${placed === "invalid" ? "off the diagram" : placed} the frontier. The question asks for a point ${want} it.`,
    });
  }

  if (criteria.length === 0) {
    criteria.push({
      id: "empty",
      ok: false,
      label: "Graph task",
      detail: "This graph question did not include a shift, control, or point to grade.",
    });
  }

  const passed = criteria.filter((item) => item.ok).length;
  const fraction = passed / criteria.length;
  const earned = Math.round(fraction * points * 100) / 100;
  return { criteria, earned, max: points, fraction };
}
