import { notFound, redirect } from "next/navigation";
import { Player } from "@/components/player";
import { getActiveClassId, getCurrentUser } from "@/lib/auth";
import { resolveStudentClassId } from "@/lib/class-context";
import { formatDay } from "@/lib/dates";
import { toPublicQuestion } from "@/lib/questions";
import { extraPlay, getAssignment, getDaily, officialPlay, resolveDay } from "@/lib/store";

export const metadata = { title: "Assignment" };

export default async function PlayPage({
  params,
  searchParams,
}: {
  params: Promise<{ assignmentId: string }>;
  searchParams: Promise<{ mode?: string; day?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { assignmentId } = await params;
  const { mode: modeRaw, day: dayRaw } = await searchParams;
  const mode = modeRaw === "redo" || modeRaw === "extra" ? modeRaw : "official";
  const loaded = await getAssignment(assignmentId);
  if (!loaded) notFound();

  const classId = await resolveStudentClassId(user, await getActiveClassId());

  // Which calendar day is being played. Links pass ?day= so a class whose teacher swapped
  // in another story still records the play under the day the student opened.
  let day: string | null = null;
  if (mode !== "extra") {
    if (dayRaw && /^\d{4}-\d{2}-\d{2}$/.test(dayRaw) && (await getDaily(dayRaw))) day = dayRaw;
    else day = loaded.publishedOn;
  }

  let assignment = loaded;
  if (mode !== "extra" && day) {
    assignment = (await resolveDay(classId, day)) ?? loaded;
  }
  if (mode === "extra" && assignment.kind !== "extra") redirect("/today");
  if (mode === "official" && day) {
    const existing = await officialPlay(user.id, day);
    if (existing) redirect(`/results/${existing.id}`);
  }
  if (mode === "redo") {
    const existing = day ? await officialPlay(user.id, day) : null;
    if (!existing) redirect(`/play/${assignment.id}?mode=official`);
  }
  if (mode === "extra") {
    const existing = await extraPlay(user.id, assignment.id);
    if (existing) redirect(`/results/${existing.id}`);
  }

  return (
    <Player
      assignmentId={assignment.id}
      day={day}
      mode={mode}
      headline={assignment.headline}
      sourceName={assignment.sourceName}
      sourceUrl={assignment.sourceUrl}
      summary={assignment.summary}
      units={assignment.units}
      questions={assignment.questions.map(toPublicQuestion)}
      isSeed={assignment.isSeed}
      dateLabel={mode !== "extra" && day ? formatDay(day) : assignment.publishedOn ? formatDay(assignment.publishedOn) : "Extra set"}
    />
  );
}
