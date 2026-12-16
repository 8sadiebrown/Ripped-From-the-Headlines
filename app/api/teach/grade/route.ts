import { getCurrentUser } from "@/lib/auth";
import { guardOrigin, json } from "@/lib/http";
import { getClass, getPlay, isEnrolled, listClassesForTeacher, setTeacherGrade } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = guardOrigin(request);
  if (blocked) return blocked;
  const user = await getCurrentUser();
  if (!user || user.role !== "teacher") return json({ message: "Teachers grade this work." }, 403);
  const body = (await request.json().catch(() => null)) as { playId?: string; score?: number | null; comment?: string } | null;
  const play = body?.playId ? await getPlay(body.playId) : null;
  if (!play) return json({ message: "That attempt was not found." }, 404);
  const classes = await listClassesForTeacher(user.id);
  let allowed = false;
  if (play.classId) {
    const classroom = await getClass(play.classId);
    allowed = classroom?.teacherId === user.id;
  }
  if (!allowed) {
    for (const classroom of classes) {
      if (await isEnrolled(classroom.id, play.userId)) allowed = true;
    }
  }
  if (!allowed) return json({ message: "That student is not in your class." }, 403);
  const score = body?.score;
  if (score != null && (typeof score !== "number" || !Number.isFinite(score) || score < 0 || score > play.totalMax + 0.001)) {
    return json({ message: `Enter a score from 0 to ${play.totalMax}.` }, 400);
  }
  const comment = typeof body?.comment === "string" ? body.comment.trim().slice(0, 1000) : null;
  await setTeacherGrade(play.id, score ?? null, comment || null);
  return json({ ok: true });
}
