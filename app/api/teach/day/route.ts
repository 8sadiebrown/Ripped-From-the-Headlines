import { getCurrentUser } from "@/lib/auth";
import { guardOrigin, json } from "@/lib/http";
import type { StoredQuestion } from "@/lib/questions";
import { clearClassDay, getAssignment, getClass, resolveDay, saveClassDay } from "@/lib/store";

export const dynamic = "force-dynamic";

type Edit = {
  id?: string;
  kind?: string;
  prompt?: string;
  modelAnswer?: string;
  rubric?: string[];
  choices?: string[];
  correctIndex?: number;
  explanation?: string;
};

export async function POST(request: Request) {
  const blocked = guardOrigin(request);
  if (blocked) return blocked;
  const user = await getCurrentUser();
  if (!user || user.role !== "teacher") return json({ message: "Teachers edit the assignment." }, 403);
  const body = (await request.json().catch(() => null)) as {
    action?: string;
    classId?: string;
    day?: string;
    assignmentId?: string;
    headline?: string;
    summary?: string;
    questions?: Edit[];
  } | null;
  if (!body?.classId || !body.day || !/^\d{4}-\d{2}-\d{2}$/.test(body.day)) return json({ message: "Missing day." }, 400);
  const classroom = await getClass(body.classId);
  if (!classroom || classroom.teacherId !== user.id) return json({ message: "That class is not yours." }, 403);

  if (body.action === "clear") {
    await clearClassDay(body.classId, body.day);
    return json({ ok: true });
  }
  if (body.action === "swap") {
    const target = body.assignmentId ? await getAssignment(body.assignmentId) : null;
    if (!target) return json({ message: "Pick an assignment to swap in." }, 400);
    await saveClassDay({ classId: body.classId, day: body.day, assignmentId: target.id, headline: null, summary: null, questions: null });
    return json({ ok: true });
  }
  if (body.action !== "edit") return json({ message: "Unknown edit." }, 400);

  const current = await resolveDay(body.classId, body.day);
  if (!current) return json({ message: "No edition for that day." }, 404);
  const headline = (body.headline ?? current.headline).trim().slice(0, 180);
  const summary = (body.summary ?? current.summary).trim().slice(0, 2000);
  if (headline.length < 8 || summary.length < 20) return json({ message: "Keep a headline and a summary." }, 400);
  const edits = new Map((body.questions ?? []).map((item) => [item.id, item]));
  const questions: StoredQuestion[] = current.questions.map((question) => {
    const edit = edits.get(question.id);
    if (!edit) return question;
    const prompt = (edit.prompt ?? question.prompt).trim().slice(0, 800);
    if (question.kind === "short") {
      const rubric = (edit.rubric ?? question.rubric).map((item) => item.trim()).filter(Boolean).slice(0, 6);
      return {
        ...question,
        prompt: prompt || question.prompt,
        modelAnswer: (edit.modelAnswer ?? question.modelAnswer).trim().slice(0, 1200) || question.modelAnswer,
        rubric: rubric.length >= 2 ? rubric : question.rubric,
      };
    }
    if (question.kind === "mcq") {
      const choices = (edit.choices ?? question.choices).map((choice) => choice.trim().slice(0, 240));
      const correctIndex = edit.correctIndex;
      return {
        ...question,
        prompt: prompt || question.prompt,
        choices: choices.length === 4 && choices.every(Boolean) ? choices : question.choices,
        correctIndex: typeof correctIndex === "number" && correctIndex >= 0 && correctIndex <= 3 ? correctIndex : question.correctIndex,
        explanation: (edit.explanation ?? question.explanation).trim().slice(0, 800) || question.explanation,
      };
    }
    return { ...question, prompt: prompt || question.prompt };
  });
  await saveClassDay({
    classId: body.classId,
    day: body.day,
    assignmentId: current.id,
    headline,
    summary,
    questions,
  });
  return json({ ok: true });
}
