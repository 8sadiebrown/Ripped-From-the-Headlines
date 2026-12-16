import { sanitizeGraphAnswer } from "./answers";
import { gradeAssignment } from "./grade-assignment";
import { marksFor, solutionAnswer, toPublicGraph, toolsFor, type GraphAnswer, type PublicGraph } from "./graph/model";
import type { GradeResult } from "./graph/grade";
import type { AnswerSet, StoredQuestion } from "./questions";

/** Feedback shown after one question is submitted. Never sent before submission. */
export type QuestionFeedback =
  | {
      kind: "mcq";
      correct: boolean;
      selectedIndex: number | null;
      correctIndex: number;
      explanation: string;
      /** One short explanation per option, or null when the set has none (fallback to explanation). */
      choiceExplanations: string[] | null;
    }
  | { kind: "short"; modelAnswer: string; rubric: string[] }
  | {
      kind: "graph";
      ok: boolean;
      earned: number;
      max: number;
      criteria: GradeResult["criteria"];
      solution: GraphAnswer;
      graph: PublicGraph;
      explanation: string;
    };

export type LockedAnswer = { questionId: string; answer: unknown };

export function feedbackFor(question: StoredQuestion, answer: unknown): QuestionFeedback {
  if (question.kind === "mcq") {
    const selected = typeof answer === "number" && Number.isInteger(answer) ? answer : null;
    const perOption =
      Array.isArray(question.choiceExplanations) &&
      question.choiceExplanations.length === question.choices.length &&
      question.choiceExplanations.every((item) => typeof item === "string" && item.trim().length > 0)
        ? question.choiceExplanations
        : null;
    return {
      kind: "mcq",
      correct: selected === question.correctIndex,
      selectedIndex: selected,
      correctIndex: question.correctIndex,
      explanation: question.explanation,
      choiceExplanations: perOption,
    };
  }
  if (question.kind === "short") {
    return { kind: "short", modelAnswer: question.modelAnswer, rubric: question.rubric };
  }
  const graphAnswer = sanitizeGraphAnswer(answer);
  const graded = gradeAssignment([question], { shorts: {}, mcq: {}, graphs: { [question.id]: graphAnswer } });
  const item = graded.items[0];
  return {
    kind: "graph",
    ok: item?.ok ?? false,
    earned: item?.earned ?? 0,
    max: question.points,
    criteria: item?.graph?.criteria ?? [],
    solution: solutionAnswer(question.spec),
    graph: toPublicGraph(question.spec),
    explanation: question.spec.explanation,
  };
}

/** Turns locked per-question answers into the answer set used for grading. */
export function answersFromLocked(questions: StoredQuestion[], locked: Map<string, unknown>): AnswerSet {
  const answers: AnswerSet = { shorts: {}, mcq: {}, graphs: {} };
  for (const question of questions) {
    if (!locked.has(question.id)) continue;
    const value = locked.get(question.id);
    if (question.kind === "short") {
      if (typeof value === "string") answers.shorts[question.id] = value.trim().slice(0, 2000);
    } else if (question.kind === "mcq") {
      if (typeof value === "number" && Number.isInteger(value)) answers.mcq[question.id] = value;
    } else {
      answers.graphs[question.id] = sanitizeGraphAnswer(value);
    }
  }
  return answers;
}

/** Validates one submitted answer. Returns a message when it is not a usable answer. */
export function checkAnswerShape(question: StoredQuestion, answer: unknown): string | null {
  if (question.kind === "short") {
    return typeof answer === "string" && answer.trim() ? null : "Write an answer before submitting.";
  }
  if (question.kind === "mcq") {
    return typeof answer === "number" && Number.isInteger(answer) && answer >= 0 && answer < question.choices.length
      ? null
      : "Choose an answer before submitting.";
  }
  const graph = sanitizeGraphAnswer(answer);
  const marks = marksFor(question.spec);
  const tools = toolsFor(question.spec);
  if (marks.includes("e1") && !graph.e1) return "Mark E1, the original equilibrium.";
  if (marks.includes("e2") && !graph.e2) return "Mark E2, the new equilibrium.";
  if (tools.includes("floor") && graph.floor == null) return "Place a price floor.";
  if (tools.includes("ceiling") && graph.ceiling == null) return "Place a price ceiling.";
  if (tools.includes("quota") && graph.quota == null) return "Place a quota.";
  if (tools.includes("tax") && graph.tax == null) return "Add the wedge.";
  return null;
}
