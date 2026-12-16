import { notFound, redirect } from "next/navigation";
import { Player } from "@/components/player";
import { getActiveClassId, getCurrentUser } from "@/lib/auth";
import { formatDay } from "@/lib/dates";
import { toPublicQuestion } from "@/lib/questions";
import { extraPlay, getAssignment, isEnrolled, officialPlay, resolveDay } from "@/lib/store";

export const metadata = { title: "Assignment" };

export default async function PlayPage({
  params,
  searchParams,
}: {
  params: Promise<{ assignmentId: string }>;
  searchParams: Promise<{ mode?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { assignmentId } = await params;
  const { mode: modeRaw } = await searchParams;
  const mode = modeRaw === "redo" || modeRaw === "extra" ? modeRaw : "official";
  const loaded = await getAssignment(assignmentId);
  if (!loaded) notFound();

  let classId = await getActiveClassId();
  if (classId && user.role === "student" && !(await isEnrolled(classId, user.id))) classId = null;

  let assignment = loaded;
  if (mode === "official" && loaded.publishedOn) {
    assignment = (await resolveDay(classId, loaded.publishedOn)) ?? loaded;
  }
  if (mode === "extra" && assignment.kind !== "extra") redirect("/today");
  if (mode === "official" && assignment.publishedOn) {
    const existing = await officialPlay(user.id, assignment.publishedOn);
    if (existing) redirect(`/results/${existing.id}`);
  }
  if (mode === "redo") {
    const existing = assignment.publishedOn ? await officialPlay(user.id, assignment.publishedOn) : null;
    if (!existing) redirect(`/play/${assignment.id}?mode=official`);
  }
  if (mode === "extra") {
    const existing = await extraPlay(user.id, assignment.id);
    if (existing) redirect(`/results/${existing.id}`);
  }

  return (
    <Player
      assignmentId={assignment.id}
      mode={mode}
      headline={assignment.headline}
      sourceName={assignment.sourceName}
      sourceUrl={assignment.sourceUrl}
      summary={assignment.summary}
      units={assignment.units}
      questions={assignment.questions.map(toPublicQuestion)}
      isSeed={assignment.isSeed}
      dateLabel={assignment.publishedOn ? formatDay(assignment.publishedOn) : "Extra set"}
    />
  );
}
