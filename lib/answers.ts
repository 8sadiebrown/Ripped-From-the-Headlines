import {
  CURVES,
  type CurveId,
  type GraphAnswer,
  clampShift,
  emptyAnswer,
} from "./graph/model";
import type { AnswerSet, StoredQuestion } from "./questions";

function finite(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.max(min, Math.min(max, value));
}

export function sanitizeGraphAnswer(input: unknown): GraphAnswer {
  const answer = emptyAnswer();
  if (!input || typeof input !== "object") return answer;
  const raw = input as Record<string, unknown>;
  if (raw.shifts && typeof raw.shifts === "object") {
    const shifts = raw.shifts as Record<string, unknown>;
    for (const curve of CURVES) {
      const value = shifts[curve];
      if (typeof value === "number" && Number.isFinite(value)) {
        answer.shifts[curve as CurveId] = clampShift(value);
      }
    }
  }
  answer.floor = finite(raw.floor, 0, 100);
  answer.ceiling = finite(raw.ceiling, 0, 100);
  answer.quota = finite(raw.quota, 0, 100);
  answer.tax = finite(raw.tax, 0, 40);
  const mark = (value: unknown) => {
    if (!value || typeof value !== "object") return null;
    const point = value as Record<string, unknown>;
    const x = finite(point.x, -5, 110);
    const y = finite(point.y, -5, 110);
    return x != null && y != null ? { x, y } : null;
  };
  answer.e1 = mark(raw.e1);
  answer.e2 = mark(raw.e2);
  if (raw.point && typeof raw.point === "object") {
    const point = raw.point as Record<string, unknown>;
    const x = finite(point.x, -5, 110);
    const y = finite(point.y, -5, 110);
    if (x != null && y != null) answer.point = { x, y };
  }
  return answer;
}

export function readAnswers(input: unknown, questions: StoredQuestion[]): { answers: AnswerSet; missing: string | null } {
  const raw = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const shortsIn = raw.shorts && typeof raw.shorts === "object" ? (raw.shorts as Record<string, unknown>) : {};
  const mcqIn = raw.mcq && typeof raw.mcq === "object" ? (raw.mcq as Record<string, unknown>) : {};
  const graphsIn = raw.graphs && typeof raw.graphs === "object" ? (raw.graphs as Record<string, unknown>) : {};
  const answers: AnswerSet = { shorts: {}, mcq: {}, graphs: {} };

  for (const question of questions) {
    if (question.kind === "short") {
      const rawShort = shortsIn[question.id];
      const text = typeof rawShort === "string" ? rawShort.trim() : "";
      if (!text) return { answers, missing: "Write an answer for every short question before finishing." };
      answers.shorts[question.id] = text.slice(0, 2000);
    } else if (question.kind === "mcq") {
      const selected = mcqIn[question.id];
      if (typeof selected !== "number" || !Number.isInteger(selected) || selected < 0 || selected >= question.choices.length) {
        return { answers, missing: "Choose an answer for every multiple-choice question." };
      }
      answers.mcq[question.id] = selected;
    } else {
      answers.graphs[question.id] = sanitizeGraphAnswer(graphsIn[question.id]);
    }
  }
  return { answers, missing: null };
}
