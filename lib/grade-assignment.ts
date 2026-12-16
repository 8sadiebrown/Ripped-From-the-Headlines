import { gradeGraph, type GradeResult } from "./graph/grade";
import type { AnswerSet, StoredQuestion } from "./questions";

export type ItemGrade = {
  id: string;
  kind: StoredQuestion["kind"];
  section?: "comprehension" | "analysis";
  earned: number;
  max: number;
  ok: boolean;
  pending: boolean;
  explanation?: string;
  graph?: GradeResult;
  correctIndex?: number;
  selectedIndex?: number | null;
};

export type GradeReport = {
  autoScore: number;
  autoMax: number;
  totalMax: number;
  shortCount: number;
  items: ItemGrade[];
};

export function gradeAssignment(questions: StoredQuestion[], answers: AnswerSet): GradeReport {
  const items: ItemGrade[] = [];
  let autoScore = 0;
  let autoMax = 0;
  let totalMax = 0;
  let shortCount = 0;

  for (const question of questions) {
    totalMax += question.points;
    if (question.kind === "short") {
      shortCount += 1;
      items.push({
        id: question.id,
        kind: "short",
        section: question.section,
        earned: 0,
        max: question.points,
        ok: false,
        pending: true,
      });
      continue;
    }
    autoMax += question.points;
    if (question.kind === "mcq") {
      const selected = answers.mcq[question.id];
      const ok = selected === question.correctIndex;
      const earned = ok ? question.points : 0;
      autoScore += earned;
      items.push({
        id: question.id,
        kind: "mcq",
        earned,
        max: question.points,
        ok,
        pending: false,
        explanation: question.explanation,
        correctIndex: question.correctIndex,
        selectedIndex: selected ?? null,
      });
      continue;
    }
    const graded = gradeGraph(question.spec, answers.graphs[question.id] ?? { shifts: {}, floor: null, ceiling: null, quota: null, tax: null, e1: null, e2: null, point: null }, question.points);
    autoScore += graded.earned;
    items.push({
      id: question.id,
      kind: "graph",
      earned: graded.earned,
      max: question.points,
      ok: graded.fraction === 1,
      pending: false,
      explanation: question.spec.explanation,
      graph: graded,
    });
  }

  return {
    autoScore: Math.round(autoScore * 100) / 100,
    autoMax,
    totalMax,
    shortCount,
    items,
  };
}
