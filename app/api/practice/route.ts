import { getCurrentUser } from "@/lib/auth";
import { gradeGraph } from "@/lib/graph/grade";
import { sanitizeGraphAnswer } from "@/lib/answers";
import { solutionAnswer, toPublicGraph } from "@/lib/graph/model";
import { guardOrigin, json } from "@/lib/http";
import { findBankQuestion } from "@/lib/practice-bank";
import { getAssignment, recordPractice } from "@/lib/store";
import { isUnitId } from "@/lib/units";
import type { StoredQuestion } from "@/lib/questions";

export const dynamic = "force-dynamic";

async function lookup(unit: string, key: string): Promise<StoredQuestion | null> {
  if (!isUnitId(unit)) return null;
  if (key.startsWith("bank:")) return findBankQuestion(unit, key.slice(5));
  if (key.startsWith("archive:")) {
    const rest = key.slice("archive:".length);
    const splitAt = rest.lastIndexOf(":");
    if (splitAt <= 0) return null;
    const assignmentId = rest.slice(0, splitAt);
    const questionId = rest.slice(splitAt + 1);
    const assignment = await getAssignment(assignmentId);
    return assignment?.questions.find((question) => question.id === questionId) ?? null;
  }
  return null;
}

export async function POST(request: Request) {
  const blocked = guardOrigin(request);
  if (blocked) return blocked;
  const user = await getCurrentUser();
  if (!user) return json({ message: "Log in first." }, 401);
  const body = (await request.json().catch(() => null)) as { unit?: string; key?: string; answer?: unknown } | null;
  if (!body?.unit || !body.key || !isUnitId(body.unit)) return json({ message: "Unknown unit." }, 400);
  const question = await lookup(body.unit, body.key);
  if (!question || question.kind === "short") return json({ message: "That question is not in this set." }, 404);

  if (question.kind === "mcq") {
    const selected = body.answer;
    const correct = selected === question.correctIndex;
    await recordPractice(user.id, body.unit, body.key, correct);
    const notes = question.choiceExplanations;
    const choiceExplanations = Array.isArray(notes) && notes.length === question.choices.length ? notes : null;
    return json({ correct, explanation: question.explanation, correctIndex: question.correctIndex, choiceExplanations });
  }

  const answer = sanitizeGraphAnswer(body.answer);
  const graded = gradeGraph(question.spec, answer, question.points);
  const correct = graded.fraction === 1;
  await recordPractice(user.id, body.unit, body.key, correct);
  return json({
    correct,
    explanation: question.spec.explanation,
    criteria: graded.criteria,
    graph: toPublicGraph(question.spec),
    solution: solutionAnswer(question.spec),
  });
}
