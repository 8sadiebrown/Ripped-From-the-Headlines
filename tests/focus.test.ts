import { describe, expect, it } from "vitest";
import { PRACTICE_BANK } from "../lib/practice-bank";
import { SEEDS } from "../lib/seed-data";
import { storyFocus } from "../lib/news";
import { assignmentFocus, isMacroUnit, preferMicro } from "../lib/units";

describe("course focus", () => {
  it("schedules about seven micro editions in every ten", () => {
    const choices = Array.from({ length: 10 }, (_, index) => preferMicro(index));
    expect(choices.filter(Boolean)).toHaveLength(7);
    expect(preferMicro(0)).toBe(true);
    expect(preferMicro(7)).toBe(false);
    expect(preferMicro(10)).toBe(true);
  });

  it("treats a tariff story as micro and a Fed story as macro", () => {
    expect(storyFocus("The president imposed a 25 percent tariff on steel imports")).toBe("micro");
    expect(storyFocus("The Federal Reserve raised the federal funds rate to fight inflation")).toBe("macro");
  });

  it("keeps graphs off macro seeds and on every micro seed", () => {
    expect(SEEDS.length).toBeGreaterThanOrEqual(4);
    for (const seed of SEEDS) {
      const graphs = seed.questions.filter((question) => question.kind === "graph");
      if (assignmentFocus(seed.units) === "macro") {
        expect(graphs).toHaveLength(0);
      } else {
        expect(graphs.length).toBeGreaterThan(0);
        for (const question of graphs) {
          if (question.kind === "graph") expect(["market", "competition", "monopoly"]).toContain(question.spec.type);
        }
      }
    }
  });

  it("does not ask macro practice to draw a diagram", () => {
    const macroGraphs = PRACTICE_BANK.filter((item) => isMacroUnit(item.unit) && item.question.kind === "graph");
    expect(macroGraphs).toHaveLength(0);
    const microGraphs = PRACTICE_BANK.filter((item) => !isMacroUnit(item.unit) && item.question.kind === "graph");
    expect(microGraphs.length).toBeGreaterThan(0);
    for (const item of microGraphs) {
      if (item.question.kind === "graph") expect(["market", "competition", "monopoly"]).toContain(item.question.spec.type);
    }
  });
});
