import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { GradeForm } from "@/components/forms";
import { getCurrentUser } from "@/lib/auth";
import { formatDay, formatScore } from "@/lib/dates";
import type { FeedbackItem } from "@/lib/ai/feedback";
import { getClass, resolveDay, roster } from "@/lib/store";

export const metadata = { title: "Review" };

export default async function DayReviewPage({ params }: { params: Promise<{ classId: string; day: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "teacher") redirect("/today");
  const { classId, day } = await params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) notFound();
  const classroom = await getClass(classId);
  if (!classroom || classroom.teacherId !== user.id) notFound();
  const assignment = await resolveDay(classId, day);
  const students = await roster(classId, day);

  return (
    <div className="stack">
      <header className="narrow">
        <p className="kicker">{classroom.name}</p>
        <h1>{formatDay(day)}</h1>
        {assignment ? <p>{assignment.headline}</p> : <p>No edition for this day.</p>}
        <div className="row">
          <Link href={`/teach/${classId}`}>Back to class</Link>
          <Link href={`/teach/${classId}/days/${day}/edit`}>Edit or swap</Link>
          <a href={`/api/teach/${classId}/export?day=${day}&kind=official`}>Export CSV</a>
        </div>
      </header>
      {students.map((student) => {
        const play = student.play;
        const feedback = play?.aiFeedback ? (JSON.parse(play.aiFeedback) as FeedbackItem[]) : [];
        return (
          <section className="card stack" key={student.userId}>
            <div className="spread">
              <h2>{student.name}</h2>
              <span className="muted">{student.email}</span>
            </div>
            {!play ? <p>Not finished.</p> : (
              <>
                <p>Automatic {formatScore(play.autoScore)}/{formatScore(play.autoMax)}. {play.teacherScore != null ? `Teacher grade ${formatScore(play.teacherScore)}/${formatScore(play.totalMax)}, the one that counts.` : "No teacher grade yet."}</p>
                {play.snapshot.questions.filter((question) => question.kind === "short").map((question) => {
                  const note = feedback.find((item) => item.questionId === question.id);
                  return (
                    <div className="answer-block" key={question.id}>
                      <h3>{question.prompt}</h3>
                      <p><strong>Student.</strong> {play.answers.shorts[question.id]}</p>
                      <p><strong>Model answer.</strong> {question.modelAnswer}</p>
                      <p><strong>Rubric.</strong> {question.rubric.join(" ")}</p>
                      {note ? <div className="ai-box"><p className="kicker">AI feedback</p><p>{note.summary}</p><p className="muted">AI feedback does not replace your grade.</p></div> : null}
                    </div>
                  );
                })}
                <GradeForm playId={play.id} totalMax={play.totalMax} initialScore={play.teacherScore} initialComment={play.teacherComment} />
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}
