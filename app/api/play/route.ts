import { getActiveClassId, getCurrentUser } from "@/lib/auth";
import { readAnswers } from "@/lib/answers";
import { gradeAssignment } from "@/lib/grade-assignment";
import { guardOrigin, json } from "@/lib/http";
import {
  extraPlay,
  getAssignment,
  insertPlay,
  isEnrolled,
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
  const body = (await request.json().catch(() => null)) as { assignmentId?: string; mode?: string; answers?: unknown } | null;
  const mode = body?.mode === "redo" || body?.mode === "extra" ? body.mode : "official";
  const loaded = body?.assignmentId ? await getAssignment(body.assignmentId) : null;
  if (!loaded) return json({ message: "That assignment is not available." }, 404);

  let classId = await getActiveClassId();
  if (!classId || !(await isEnrolled(classId, user.id))) classId = null;

  let assignment = loaded;
  if (mode !== "extra" && loaded.publishedOn) {
    assignment = (await resolveDay(classId, loaded.publishedOn)) ?? loaded;
  }
  if (mode === "extra" && assignment.kind !== "extra") return json({ message: "That set is not an extra." }, 400);
  if (mode === "official") {
    if (!assignment.publishedOn) return json({ message: "This set is not a daily edition." }, 400);
    const existing = await officialPlay(user.id, assignment.publishedOn);
    if (existing) return json({ playId: existing.id, already: true });
  }
  if (mode === "redo") {
    const existing = assignment.publishedOn ? await officialPlay(user.id, assignment.publishedOn) : null;
    if (!existing) return json({ message: "Finish the edition before redoing it." }, 400);
  }
  if (mode === "extra") {
    const existing = await extraPlay(user.id, assignment.id);
    if (existing) return json({ playId: existing.id, already: true });
  }

  const parsed = readAnswers(body?.answers, assignment.questions);
  if (parsed.missing) return json({ message: parsed.missing }, 400);
  const report = gradeAssignment(assignment.questions, parsed.answers);
  try {
    const play = await insertPlay({
      userId: user.id,
      assignmentId: assignment.id,
      classId,
      day: mode === "official" ? assignment.publishedOn : null,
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
    if (/unique/i.test(message) && mode === "official" && assignment.publishedOn) {
      const existing = await officialPlay(user.id, assignment.publishedOn);
      if (existing) return json({ playId: existing.id, already: true });
    }
    if (/unique/i.test(message) && mode === "extra") {
      const existing = await extraPlay(user.id, assignment.id);
      if (existing) return json({ playId: existing.id, already: true });
    }
    return json({ message: "Could not save the attempt." }, 500);
  }
}
