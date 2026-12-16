import Link from "next/link";
import { redirect } from "next/navigation";
import { ClassSwitcher, GenerateButton, JoinForm } from "@/components/forms";
import { getActiveClassId, getCurrentUser } from "@/lib/auth";
import { ensureToday, generationStatus } from "@/lib/daily";
import { formatDay, formatScore, todayISO } from "@/lib/dates";
import { currentStreak } from "@/lib/streak";
import { completedDays, isEnrolled, listClassesForStudent, officialPlay, resolveDay, scheduledDays } from "@/lib/store";
import { unitLabel } from "@/lib/units";

export const metadata = { title: "Today" };

export default async function TodayPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const day = todayISO();
  await ensureToday();
  const classes = user.role === "student" ? await listClassesForStudent(user.id) : [];
  let classId = await getActiveClassId();
  if (user.role === "student") {
    if (!classId || !(await isEnrolled(classId, user.id))) classId = classes.find((item) => !item.archived)?.id ?? null;
  }
  const assignment = (await resolveDay(classId, day)) ?? (await ensureToday());
  const play = await officialPlay(user.id, day);
  const streak = currentStreak(await completedDays(user.id), await scheduledDays(), day);
  const status = await generationStatus(user.id);
  const shown = play?.snapshot ?? assignment;

  return (
    <div className="narrow stack">
      <header>
        <p className="kicker">{formatDay(day)}</p>
        <h1>Today&apos;s headline</h1>
        <p className="streak" aria-label={`${streak.count} day streak`}>
          <span className="streak-count">{streak.count}</span>
          <span>day streak</span>
          <span className="muted">{streak.doneToday ? "Today is in the books." : "Finish today to keep it going."}</span>
        </p>
      </header>
      {user.role === "student" && classes.length === 0 ? (
        <section className="card stack">
          <h2>Join your class</h2>
          <p>You can still play today. A join code puts your score on the teacher&apos;s list.</p>
          <JoinForm compact />
        </section>
      ) : null}
      <ClassSwitcher classes={classes.filter((item) => !item.archived)} activeId={classId} />
      <article className="card stack">
        {shown.isSeed || assignment.isSeed ? <p className="banner">Sample edition. This is seed content from a real past story, not a live morning edition.</p> : null}
        <p className="kicker">{play ? "Finished" : "Featured"}</p>
        <h2>{shown.headline}</h2>
        <p className="muted">{shown.sourceName}</p>
        <ul className="chips">{(shown.units || []).map((unit) => <li key={unit} className="chip">{unitLabel(unit)}</li>)}</ul>
        {play ? (
          <>
            <p className="hero-score">{formatScore(play.teacherScore ?? play.autoScore)}<span style={{ fontSize: "1.2rem" }}>/{formatScore(play.teacherScore != null ? play.totalMax : play.autoMax)}</span></p>
            <p className="muted">{play.teacherScore != null ? "Teacher grade, the one that counts." : `Automatic score. ${play.snapshot.questions.filter((question) => question.kind === "short").length} short answers are with your teacher.`}</p>
            <div className="row">
              <Link className="btn primary" href={`/results/${play.id}`}>See results</Link>
              <Link className="btn" href={`/play/${assignment.id}?mode=redo`}>Redo for practice</Link>
            </div>
          </>
        ) : (
          <>
            <p>{assignment.summary}</p>
            <Link className="btn primary" href={`/play/${assignment.id}?mode=official`}>Start today&apos;s headline</Link>
          </>
        )}
      </article>
      <section className="card stack">
        <h2>More stories</h2>
        <p>The morning job stores the other economics stories it finds. Generate more builds a set from one of them and caches it, so the next person does not spend another model call.</p>
        <p className="muted">
          {status.hasKey
            ? `${status.remaining} of ${status.limit} new generations left today. Opening a set that already exists is free.`
            : "Without an API key, Generate more opens another labeled sample. Live stories need GEMINI_API_KEY and the daily fetch."}
          {status.stored > 0 ? ` ${status.stored} stories are stored from the last few days.` : ""}
        </p>
        <GenerateButton />
      </section>
    </div>
  );
}
