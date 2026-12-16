import { getCurrentUser } from "@/lib/auth";
import { loadAttempt, readMode } from "@/lib/attempt";
import { checkAnswerShape, feedbackFor } from "@/lib/feedback";
import { guardOrigin, json } from "@/lib/http";
import { extraPlay, lockAnswer, lockedAnswers, officialPlay } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Submits (locks) one question and returns its feedback. */
export async function POST(request: Request) {
  const blocked = guardOrigin(request);
  if (blocked) return blocked;
  const user = await getCurrentUser();
  if (!user) return json({ message: "Log in first." }, 401);
  const body = (await request.json().catch(() => null)) as
    | { assignmentId?: string; mode?: string; day?: string | null; questionId?: string; answer?: unknown }
    | null;
  if (!body?.assignmentId || !body.questionId) return json({ message: "Missing question." }, 400);
  const mode = readMode(body.mode);
  const attempt = await loadAttempt(user, body.assignmentId, mode, body.day);
  if (!attempt) return json({ message: "That assignment is not available." }, 404);
  const { assignment, day } = attempt;
  if (mode === "extra" && assignment.kind !== "extra") return json({ message: "That set is not an extra." }, 400);
  if (mode === "official" && !day) return json({ message: "This set is not a daily edition." }, 400);

  const question = assignment.questions.find((item) => item.id === body.questionId);
  if (!question) return json({ message: "That question is not in this assignment." }, 404);

  // Already finished attempts are reviewed on the results page.
  if (mode === "redo" && !(day && (await officialPlay(user.id, day)))) {
    return json({ message: "Finish the edition before redoing it." }, 400);
  }
  const finished =
    mode === "extra" ? await extraPlay(user.id, assignment.id) : mode === "official" && day ? await officialPlay(user.id, day) : null;
  if (finished) return json({ message: "This attempt is already finished.", playId: finished.id }, 409);

  const existing = await lockedAnswers(user.id, assignment.id, mode, mode === "extra" ? null : day);
  let answer = body.answer;
  if (existing.has(question.id)) {
    answer = existing.get(question.id);
  } else {
    const problem = checkAnswerShape(question, answer);
    if (problem) return json({ message: problem }, 400);
    if (question.kind === "short" && typeof answer === "string") answer = answer.trim().slice(0, 2000);
    answer = await lockAnswer(user.id, assignment.id, mode, mode === "extra" ? null : day, question.id, answer);
  }
  const locked = await lockedAnswers(user.id, assignment.id, mode, mode === "extra" ? null : day);
  return json({
    questionId: question.id,
    answer,
    feedback: feedbackFor(question, answer),
    submittedCount: assignment.questions.filter((item) => locked.has(item.id)).length,
    total: assignment.questions.length,
  });
}
