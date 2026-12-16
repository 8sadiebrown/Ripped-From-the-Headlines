import { getActiveClassId, getCurrentUser } from "@/lib/auth";
import { resolveStudentClassId } from "@/lib/class-context";
import { readAnswers } from "@/lib/answers";
import { answersFromLocked } from "@/lib/feedback";
import { gradeAssignment } from "@/lib/grade-assignment";
import { guardOrigin, json } from "@/lib/http";
import {
  extraPlay,
  getAssignment,
  getDaily,
  insertPlay,
  lockedAnswers,
  officialPlay,
  resolveDay,
  snapshotFrom,
} from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardOrigin(request);
  if (blocked) return blocked;
  const user = await getCurrentUser();
  if (!user) return json({ message: "Log in first." }, 401);
  const body = (await request.json().catch(() => null)) as { assignmentId?: string; mode?: string; day?: string | null; answers?: unknown } | null;
  const mode = body?.mode === "redo" || body?.mode === "extra" ? body.mode : "official";
  const loaded = body?.assignmentId ? await getAssignment(body.assignmentId) : null;
  if (!loaded) return json({ message: "That assignment is not available." }, 404);

  const classId = await resolveStudentClassId(user, await getActiveClassId());

  let day: string | null = null;
  if (mode !== "extra") {
    const requested = typeof body?.day === "string" ? body.day : "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(requested) && (await getDaily(requested))) day = requested;
    else day = loaded.publishedOn;
  }

  let assignment = loaded;
  if (mode !== "extra" && day) {
    assignment = (await resolveDay(classId, day)) ?? loaded;
  }
  if (mode === "extra" && assignment.kind !== "extra") return json({ message: "That set is not an extra." }, 400);
  if (mode === "official") {
    if (!day) return json({ message: "This set is not a daily edition." }, 400);
    const existing = await officialPlay(user.id, day);
    if (existing) return json({ playId: existing.id, already: true });
  }
  if (mode === "redo") {
    const existing = day ? await officialPlay(user.id, day) : null;
    if (!existing) return json({ message: "Finish the edition before redoing it." }, 400);
  }
  if (mode === "extra") {
    const existing = await extraPlay(user.id, assignment.id);
    if (existing) return json({ playId: existing.id, already: true });
  }

  // Score from the answers locked question by question on the server, never from the client payload.
  const locked = await lockedAnswers(user.id, assignment.id, mode, mode === "extra" ? null : day);
  const unsubmitted = assignment.questions.filter((question) => !locked.has(question.id));
  if (unsubmitted.length > 0) {
    return json({ message: `Submit every question before finishing. ${unsubmitted.length} left.` }, 400);
  }
  const parsed = readAnswers(answersFromLocked(assignment.questions, locked), assignment.questions);
  if (parsed.missing) return json({ message: parsed.missing }, 400);
  const report = gradeAssignment(assignment.questions, parsed.answers);
  try {
    const play = await insertPlay({
      userId: user.id,
      assignmentId: assignment.id,
      classId,
      day: mode === "official" ? day : null,
      mode,
      answers: parsed.answers,
      snapshot: snapshotFrom(assignment),
      autoScore: report.autoScore,
      autoMax: report.autoMax,
      totalMax: report.totalMax,
    });
    return json({ playId: play.id });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/unique/i.test(message) && mode === "official" && day) {
      const existing = await officialPlay(user.id, day);
      if (existing) return json({ playId: existing.id, already: true });
    }
    if (/unique/i.test(message) && mode === "extra") {
      const existing = await extraPlay(user.id, assignment.id);
      if (existing) return json({ playId: existing.id, already: true });
    }
    return json({ message: "Could not save the attempt." }, 500);
  }
}
