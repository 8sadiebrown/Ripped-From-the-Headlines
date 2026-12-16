import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { GraphBoard } from "@/components/graph-board";
import { FeedbackButton } from "@/components/forms";
import { getCurrentUser } from "@/lib/auth";
import { geminiKey } from "@/lib/ai/generate";
import type { FeedbackItem } from "@/lib/ai/feedback";
import { formatDay, formatScore, todayISO } from "@/lib/dates";
import { solutionAnswer, toPublicGraph } from "@/lib/graph/model";
import { gradeAssignment } from "@/lib/grade-assignment";
import { currentStreak } from "@/lib/streak";
import { completedDays, getPlay, isStudyingSolo, scheduledDays } from "@/lib/store";
import { unitLabel } from "@/lib/units";

export const metadata = { title: "Results" };

function tone(fraction: number): string {
  if (fraction >= 0.9) return "Sharp reading.";
  if (fraction >= 0.7) return "Solid work.";
  if (fraction >= 0.5) return "You have the shape of it.";
  return "The diagrams will be clearer on the next story.";
}

export default async function ResultsPage({ params }: { params: Promise<{ playId: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { playId } = await params;
  const play = await getPlay(playId);
  if (!play || play.userId !== user.id) notFound();
  const report = gradeAssignment(play.snapshot.questions, play.answers);
  const fraction = report.autoMax ? report.autoScore / report.autoMax : 0;
  const day = todayISO();
  const streak = currentStreak(await completedDays(user.id), await scheduledDays(), day);
  const feedback = play.aiFeedback ? (JSON.parse(play.aiFeedback) as FeedbackItem[]) : null;
  const autoMarks = report.items.filter((item) => item.kind !== "short");
  const solo = await isStudyingSolo(user);

  return (
    <div className="narrow stack">
      <header>
        <p className="kicker">{play.mode === "extra" ? "Extra practice" : play.mode === "redo" ? "Redo" : play.day ? formatDay(play.day) : "Results"}</p>
        <h1>{play.snapshot.headline}</h1>
        {play.mode === "official" ? (
          <p className="streak"><span className="streak-count">{streak.count}</span><span>day streak</span></p>
        ) : (
          <p className="muted">{play.mode === "redo" ? "Practice redo. Your official score is unchanged." : "Extra practice is separate from the daily streak."}</p>
        )}
      </header>
      <section className="card">
        {play.teacherScore != null ? (
          <div className="teacher-grade">
            <p className="kicker">Teacher grade</p>
            <p className="hero-score">{formatScore(play.teacherScore)}<span style={{ fontSize: "1.2rem" }}>/{formatScore(play.totalMax)}</span></p>
            <p>This is the grade that counts.{play.teacherComment ? ` ${play.teacherComment}` : ""}</p>
          </div>
        ) : (
          <>
            <p className="hero-score">{formatScore(report.autoScore)}<span style={{ fontSize: "1.2rem" }}>/{formatScore(report.autoMax)}</span></p>
            <p>{tone(fraction)} Automatic score from the graphs and multiple choice.</p>
          </>
        )}
        <ul className="marks" aria-label="Automatic items">
          {autoMarks.map((item) => <li key={item.id} className={item.ok ? "hit" : "miss"} title={item.ok ? "Correct" : "Missed"} />)}
        </ul>
        {report.shortCount > 0 && play.teacherScore == null ? <p className="muted">{report.shortCount} short answers are saved {solo ? "to your progress" : "for your teacher"}. The automatic score does not include them yet.</p> : null}
        <ul className="chips">{play.snapshot.units.map((unit) => <li key={unit} className="chip">{unitLabel(unit)}</li>)}</ul>
      </section>

      {play.snapshot.questions.map((question) => {
        const item = report.items.find((entry) => entry.id === question.id);
        if (question.kind === "graph" && item?.graph) {
          const student = play.answers.graphs[question.id];
          return (
            <section className="card stack" key={question.id}>
              <h2>Graph</h2>
              <p>{question.prompt}</p>
              <p>{item.ok ? "The graph matches." : "Here is the diagram next to one correct version."}</p>
              {item.graph.criteria.map((criterion) => <p key={criterion.id}>{criterion.ok ? "Right: " : "Check: "}{criterion.detail}</p>)}
              <h3>Your diagram</h3>
              {student ? <GraphBoard graph={toPublicGraph(question.spec)} value={student} readOnly /> : null}
              <h3>A correct diagram</h3>
              <GraphBoard graph={toPublicGraph(question.spec)} value={solutionAnswer(question.spec)} readOnly annotated />
              <p>{question.spec.explanation}</p>
            </section>
          );
        }
        if (question.kind === "mcq") {
          const selected = play.answers.mcq[question.id];
          return (
            <section className="card" key={question.id}>
              <h2>{question.prompt}</h2>
              <p>Your answer: {question.choices[selected ?? -1] ?? "None"}</p>
              <p>{item?.ok ? "Correct." : `The keyed answer is: ${question.choices[question.correctIndex]}`}</p>
              <p>{question.explanation}</p>
            </section>
          );
        }
        if (question.kind === "short") {
          const note = feedback?.find((entry) => entry.questionId === question.id);
          return (
            <section className="card" key={question.id}>
              <p className="kicker">{question.section === "comprehension" ? "Comprehension" : "Analysis"}</p>
              <h2>{question.prompt}</h2>
              <p><strong>Your answer.</strong> {play.answers.shorts[question.id]}</p>
              <p><strong>Model answer.</strong> {question.modelAnswer}</p>
              <p><strong>Rubric.</strong> {question.rubric.join(" ")}</p>
              {note ? (
                <div className="ai-box">
                  <p className="kicker">AI feedback</p>
                  <p>{note.summary}</p>
                  {note.rubric.map((criterion) => (
                    <p key={criterion.criterion}>{criterion.met ? "Met: " : "Missing: "}{criterion.criterion} {criterion.note}</p>
                  ))}
                  <p className="muted">This is AI feedback, not a grade. Your teacher&apos;s grade is the one that counts.</p>
                </div>
              ) : null}
            </section>
          );
        }
        return null;
      })}

      {!feedback && play.snapshot.questions.some((question) => question.kind === "short") ? (
        <section className="card stack">
          <h2>AI feedback</h2>
          <p>Optional comments compare your short answers with the rubric. They are labeled as AI feedback. {geminiKey() ? "Your answer text is sent to Gemini when you ask." : "Add GEMINI_API_KEY to turn this on."}</p>
          {geminiKey() ? <FeedbackButton playId={play.id} /> : null}
        </section>
      ) : null}

      <div className="row">
        <Link className="btn" href="/today">Today</Link>
        <Link className="btn" href="/archive">Archive</Link>
        <Link className="btn" href="/practice">Practice</Link>
        {play.mode === "official" ? <Link className="btn" href={play.day ? `/play/${play.assignmentId}?mode=redo&day=${play.day}` : `/play/${play.assignmentId}?mode=redo`}>Redo for practice</Link> : null}
      </div>
    </div>
  );
}
