import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArchiveButton } from "@/components/forms";
import { getCurrentUser } from "@/lib/auth";
import { ensureToday } from "@/lib/daily";
import { formatScore, todayISO } from "@/lib/dates";
import { extraPlaysForClass, getClass, listArticles, resolveDay, roster } from "@/lib/store";

export const metadata = { title: "Class" };

export default async function ClassPage({ params }: { params: Promise<{ classId: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "teacher") redirect("/today");
  const { classId } = await params;
  const classroom = await getClass(classId);
  if (!classroom || classroom.teacherId !== user.id) notFound();
  const day = todayISO();
  await ensureToday();
  const assignment = await resolveDay(classId, day);
  const students = await roster(classId, day);
  const finished = students.filter((student) => student.play);
  const extras = await extraPlaysForClass(classId);
  const articles = await listArticles(8);

  return (
    <div className="stack">
      <header>
        <p className="kicker">{classroom.schoolYear || "Class"}{classroom.archived ? " · archived" : ""}</p>
        <h1>{classroom.name}</h1>
        <p className="join-code" aria-label="Join code">{classroom.joinCode}</p>
        <div className="row">
          <ArchiveButton classId={classroom.id} archived={classroom.archived} />
          <Link className="btn" href={`/teach/${classroom.id}/days/${day}/edit`}>Edit today&apos;s assignment</Link>
        </div>
      </header>
      <section className="card stack">
        <div className="spread">
          <h2>Today&apos;s headline</h2>
          <span className="muted">{finished.length} of {students.length} finished</span>
        </div>
        {assignment ? (
          <>
            {assignment.isSeed ? <p className="banner">Sample edition. Connect GEMINI_API_KEY and the daily cron to replace it with a live story.</p> : null}
            <h3>{assignment.headline}</h3>
            <p>{assignment.summary}</p>
          </>
        ) : <p>No edition for today yet.</p>}
        <div className="row">
          <Link href={`/teach/${classroom.id}/days/${day}`}>Review answers</Link>
          <a href={`/api/teach/${classroom.id}/export?day=${day}&kind=official`}>Export daily CSV</a>
        </div>
      </section>
      <div className="table-wrap card">
        <table className="roster">
          <thead><tr><th>Student</th><th>Status</th><th>Automatic</th><th>Teacher</th></tr></thead>
          <tbody>
            {students.map((student) => (
              <tr key={student.userId}>
                <td data-label="Student">{student.name}<br /><span className="muted">{student.email}</span></td>
                <td data-label="Status">{student.play ? "Finished" : "Not yet"}</td>
                <td data-label="Automatic">{student.play ? `${formatScore(student.play.autoScore)}/${formatScore(student.play.autoMax)}` : "—"}</td>
                <td data-label="Teacher">{student.play?.teacherScore != null ? formatScore(student.play.teacherScore) : "—"}</td>
              </tr>
            ))}
            {students.length === 0 ? <tr><td colSpan={4}>No students have joined yet.</td></tr> : null}
          </tbody>
        </table>
      </div>
      <section className="card stack">
        <div className="spread">
          <h2>Extra practice</h2>
          <a href={`/api/teach/${classroom.id}/export?day=${day}&kind=extra`}>Export extra CSV</a>
        </div>
        <p className="muted">These completions are not part of the daily assignment.</p>
        {extras.length === 0 ? <p>No extra sets finished yet.</p> : (
          <ul className="day-list">
            {extras.map((play) => (
              <li key={play.id} className="spread">
                <span>{play.name} · {play.snapshot.headline}</span>
                <span className="muted">{formatScore(play.teacherScore ?? play.autoScore)}/{formatScore(play.teacherScore != null ? play.totalMax : play.autoMax)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="card stack">
        <h2>Stories stored from the feeds</h2>
        {articles.length === 0 ? <p className="muted">None yet. The cron route fetches them each morning.</p> : (
          <ul>
            {articles.map((article) => (
              <li key={article.id}><a href={article.url}>{article.title}</a> <span className="muted">{article.source} · {article.fetchedOn}</span></li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
