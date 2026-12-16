import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { EditForm } from "@/components/edit-form";
import { getCurrentUser } from "@/lib/auth";
import { formatDay } from "@/lib/dates";
import { ensureToday } from "@/lib/daily";
import { getClass, listRecentAssignments, resolveDay } from "@/lib/store";

export const metadata = { title: "Edit assignment" };

export default async function EditDayPage({ params }: { params: Promise<{ classId: string; day: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "teacher") redirect("/today");
  const { classId, day } = await params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) notFound();
  const classroom = await getClass(classId);
  if (!classroom || classroom.teacherId !== user.id) notFound();
  await ensureToday();
  const assignment = await resolveDay(classId, day);
  if (!assignment) notFound();
  const options = (await listRecentAssignments(40)).map((item) => ({
    id: item.id,
    headline: item.headline,
    label: `${item.kind === "daily" && item.publishedOn ? item.publishedOn : "Extra"} · ${item.isSeed ? "Sample · " : ""}${item.headline}`,
  }));
  if (!options.some((option) => option.id === assignment.id)) {
    options.unshift({ id: assignment.id, headline: assignment.headline, label: assignment.headline });
  }
  const questions = assignment.questions.map((question) => {
    if (question.kind === "short") {
      return { id: question.id, kind: question.kind, prompt: question.prompt, modelAnswer: question.modelAnswer, rubric: question.rubric };
    }
    if (question.kind === "mcq") {
      return { id: question.id, kind: question.kind, prompt: question.prompt, choices: question.choices, correctIndex: question.correctIndex, explanation: question.explanation };
    }
    return { id: question.id, kind: question.kind, prompt: question.prompt };
  });
  return (
    <div className="narrow stack">
      <header>
        <p className="kicker">{classroom.name}</p>
        <h1>Edit {formatDay(day)}</h1>
        <p><Link href={`/teach/${classId}`}>Back to class</Link></p>
      </header>
      <EditForm
        classId={classId}
        day={day}
        assignmentId={assignment.id}
        headline={assignment.headline}
        summary={assignment.summary}
        questions={questions}
        options={options}
      />
    </div>
  );
}
