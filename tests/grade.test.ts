import { describe, expect, it } from "vitest";
import { gradeGraph } from "../lib/graph/grade";
import {
  emptyAnswer,
  outcomePoint,
  type GraphAnswer,
  type GraphSpec,
  type GraphType,
} from "../lib/graph/model";

function spec(type: GraphType, expect: GraphSpec["expect"]): GraphSpec {
  return {
    type,
    expect,
    axis: { x: "Quantity", y: "Price" },
    explanation: "A labeled explanation of the diagram.",
  };
}

function withAnswer(patch: Partial<GraphAnswer>): GraphAnswer {
  return { ...emptyAnswer(), ...patch, shifts: patch.shifts ?? {} };
}

describe("gradeGraph", () => {
  it("gives full credit for a rightward demand shift and the new intersection", () => {
    const task = spec("market", { shifts: { demand: "right" }, markEquilibrium: true });
    const answer = withAnswer({ shifts: { demand: 16 }, e1: { x: 40, y: 50 }, e2: { x: 48, y: 58 } });
    const result = gradeGraph(task, answer, 4);
    expect(result.criteria.every((item) => item.ok)).toBe(true);
    expect(result.earned).toBe(4);
    expect(outcomePoint("market", answer)).toEqual({ x: 48, y: 58, note: "equilibrium" });
  });

  it("accepts the direction without requiring a specific distance", () => {
    const task = spec("market", { shifts: { demand: "right" } });
    const result = gradeGraph(task, withAnswer({ shifts: { demand: 10 } }), 2);
    expect(result.criteria[0]?.ok).toBe(true);
    expect(gradeGraph(task, withAnswer({ shifts: { demand: 7 } }), 2).criteria[0]?.ok).toBe(false);
  });

  it("marks a leftward move wrong when the story calls for a rightward shift", () => {
    const task = spec("market", { shifts: { demand: "right" }, markEquilibrium: true });
    const answer = withAnswer({ shifts: { demand: -16 }, e1: { x: 40, y: 50 }, e2: { x: 32, y: 42 } });
    const result = gradeGraph(task, answer, 4);
    expect(result.criteria.find((item) => item.id === "shift-demand")?.ok).toBe(false);
    expect(result.criteria.find((item) => item.id === "e1")?.ok).toBe(true);
    expect(result.criteria.find((item) => item.id === "e2")?.ok).toBe(false);
    expect(result.earned).toBe(1.33);
    expect(result.criteria.find((item) => item.id === "shift-demand")?.detail).toMatch(/left/);
  });

  it("penalizes moving a curve that should stay put", () => {
    const task = spec("market", { shifts: { demand: "right" }, markEquilibrium: true });
    const answer = withAnswer({ shifts: { demand: 16, supply: 16 }, e1: { x: 40, y: 50 }, e2: { x: 56, y: 50 } });
    const result = gradeGraph(task, answer, 4);
    expect(result.criteria.find((item) => item.id === "still-supply")?.ok).toBe(false);
    expect(result.criteria.find((item) => item.id === "e1")?.ok).toBe(true);
    expect(result.criteria.find((item) => item.id === "e2")?.ok).toBe(false);
    expect(result.earned).toBe(2);
  });

  it("grades a binding price floor above equilibrium and the quantity demanded", () => {
    const task = spec("market", { floor: "binding", markEquilibrium: true });
    const good = withAnswer({ floor: 64, e1: { x: 40, y: 50 } });
    const graded = gradeGraph(task, good, 4);
    expect(graded.criteria.every((item) => item.ok)).toBe(true);
    expect(gradeGraph(task, withAnswer({ floor: 40 }), 1).criteria[0]?.ok).toBe(false);
    expect(gradeGraph(task, withAnswer({ floor: null }), 1).criteria[0]?.ok).toBe(false);
    expect(gradeGraph(task, withAnswer({ floor: 64, e1: { x: 26, y: 64 } }), 4).criteria.find((item) => item.id === "e1")?.ok).toBe(false);
  });

  it("grades a nonbinding floor, a binding ceiling, and a binding quota", () => {
    expect(gradeGraph(spec("market", { floor: "nonbinding" }), withAnswer({ floor: 30 }), 1).fraction).toBe(1);
    expect(gradeGraph(spec("market", { ceiling: "binding" }), withAnswer({ ceiling: 36 }), 1).fraction).toBe(1);
    expect(gradeGraph(spec("market", { ceiling: "binding" }), withAnswer({ ceiling: 70 }), 1).fraction).toBe(0);
    expect(gradeGraph(spec("market", { quota: "binding" }), withAnswer({ quota: 26 }), 1).fraction).toBe(1);
    expect(gradeGraph(spec("market", { quota: "binding" }), withAnswer({ quota: 55 }), 1).fraction).toBe(0);
    expect(gradeGraph(spec("market", { ceiling: "nonbinding" }), withAnswer({ ceiling: 70 }), 1).fraction).toBe(1);
  });

  it("requires a visible tax or tariff wedge", () => {
    const task = spec("market", { tax: "present" });
    expect(gradeGraph(task, withAnswer({ tax: 12 }), 1).fraction).toBe(1);
    expect(gradeGraph(task, withAnswer({ tax: 4 }), 1).fraction).toBe(0);
    expect(gradeGraph(task, withAnswer({ tax: null }), 1).fraction).toBe(0);
  });

  it("grades the price buyers pay after a wedge", () => {
    const task = spec("market", { tax: "present", markEquilibrium: true });
    const answer = withAnswer({ tax: 12, e1: { x: 40, y: 50 }, e2: { x: 34, y: 56 } });
    expect(gradeGraph(task, answer, 2).fraction).toBe(1);
  });

  it("grades a production possibilities point used for scarcity", () => {
    const onCurve = 70 / Math.SQRT2;
    expect(gradeGraph(spec("ppc", { ppcPoint: "inside" }), withAnswer({ point: { x: 18, y: 18 } }), 1).fraction).toBe(1);
    expect(gradeGraph(spec("ppc", { ppcPoint: "on" }), withAnswer({ point: { x: onCurve, y: onCurve } }), 1).fraction).toBe(1);
    expect(gradeGraph(spec("ppc", { ppcPoint: "outside" }), withAnswer({ point: { x: 62, y: 62 } }), 1).fraction).toBe(1);
    expect(gradeGraph(spec("ppc", { ppcPoint: "inside" }), withAnswer({ point: { x: 62, y: 62 } }), 1).fraction).toBe(0);
  });

  it("treats a missed equilibrium mark as a partial score", () => {
    const task = spec("market", { shifts: { supply: "left" }, markEquilibrium: true });
    const answer = withAnswer({ shifts: { supply: -16 }, e1: { x: 40, y: 50 }, e2: { x: 10, y: 10 } });
    const result = gradeGraph(task, answer, 4);
    expect(result.criteria.find((item) => item.id === "shift-supply")?.ok).toBe(true);
    expect(result.criteria.find((item) => item.id === "e1")?.ok).toBe(true);
    expect(result.criteria.find((item) => item.id === "e2")?.ok).toBe(false);
    expect(result.earned).toBe(2.67);
  });
});
