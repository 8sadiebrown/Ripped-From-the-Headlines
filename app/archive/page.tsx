import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { formatDay, formatShortDay, monthGrid, monthKey, shiftMonth, todayISO } from "@/lib/dates";
import { completedDays, listDailies, officialPlay } from "@/lib/store";

export const metadata = { title: "Archive" };

export default async function ArchivePage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const query = await searchParams;
  const today = todayISO();
  const dailies = await listDailies();
  const byDay = new Map(dailies.filter((item) => item.publishedOn).map((item) => [item.publishedOn as string, item]));
  const done = new Set(await completedDays(user.id));
  const month = /^\d{4}-\d{2}$/.test(query.month || "") ? (query.month as string) : monthKey(dailies[0]?.publishedOn || today);
  const cells = monthGrid(month);
  const plays = await Promise.all([...done].map(async (day) => [day, await officialPlay(user.id, day)] as const));
  const scoreByDay = new Map(plays.filter((entry) => entry[1]).map(([day, play]) => [day, play!]));

  return (
    <div className="stack">
      <header className="narrow">
        <p className="kicker">Archive</p>
        <h1>Every edition</h1>
        <p className="lede">Play a day you missed, or open one you already finished. The first finish is the one that counts for the streak and for your teacher.</p>
      </header>
      <section className="card">
        <div className="spread">
          <h2 style={{ margin: 0 }}>{month}</h2>
          <div className="row">
            <Link href={`/archive?month=${shiftMonth(month, -1)}`}>Previous month</Link>
            <Link href={`/archive?month=${shiftMonth(month, 1)}`}>Next month</Link>
          </div>
        </div>
        <div className="calendar" aria-label="Calendar of editions">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((label) => <span className="dow" key={label}>{label}</span>)}
          {cells.map((cell) => {
            const edition = byDay.get(cell.iso);
            const className = [cell.inMonth ? "" : "out", edition ? "has" : "", done.has(cell.iso) ? "done" : "", cell.iso === today ? "today" : ""].filter(Boolean).join(" ");
            if (!edition || !cell.inMonth) return <span className={`cell ${className}`} key={cell.iso}>{Number(cell.iso.slice(-2))}</span>;
            const finishedPlay = scoreByDay.get(cell.iso);
            const href = finishedPlay ? `/results/${finishedPlay.id}` : `/play/${edition.id}?mode=official&day=${cell.iso}`;
            return <Link key={cell.iso} className={className} href={href} aria-label={`${formatDay(cell.iso)}${done.has(cell.iso) ? ", finished" : ""}`}>{Number(cell.iso.slice(-2))}</Link>;
          })}
        </div>
      </section>
      <ul className="day-list">
        {dailies.map((edition) => {
          const day = edition.publishedOn;
          if (!day) return null;
          const play = scoreByDay.get(day);
          const finished = done.has(day);
          return (
            <li key={edition.id}>
              <Link className="card" href={finished && play ? `/results/${play.id}` : `/play/${edition.id}?mode=${finished ? "redo" : "official"}&day=${day}`}>
                <div className="spread">
                  <strong>{formatShortDay(day)}</strong>
                  <span className="muted">{finished ? `Finished · ${play ? `${play.autoScore}/${play.autoMax}` : ""}` : day > today ? "" : day === today ? "Today" : "Not played"}</span>
                </div>
                <span>{edition.headline}</span>
                {edition.isSeed ? <span className="muted"> Sample edition</span> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
