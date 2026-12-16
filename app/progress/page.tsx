import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { todayISO } from "@/lib/dates";
import { currentStreak } from "@/lib/streak";
import { completedDays, masteryFor, scheduledDays } from "@/lib/store";
import { UNITS } from "@/lib/units";

export const metadata = { title: "Progress" };

export default async function ProgressPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const today = todayISO();
  const done = await completedDays(user.id);
  const streak = currentStreak(done, await scheduledDays(), today);
  const mastery = new Map((await masteryFor(user.id)).map((item) => [item.unit, item]));
  return (
    <div className="narrow stack">
      <header>
        <p className="kicker">Progress</p>
        <h1>{user.name}</h1>
        <p className="streak"><span className="streak-count">{streak.count}</span><span>day streak</span></p>
        <p className="muted">{done.length} daily edition{done.length === 1 ? "" : "s"} finished.</p>
      </header>
      <ul className="day-list">
        {UNITS.map((unit) => {
          const stats = mastery.get(unit.id);
          const percent = stats && stats.attempted ? Math.round((stats.correct / stats.attempted) * 100) : null;
          return (
            <li key={unit.id} className="card">
              <div className="spread">
                <Link href={`/practice/${unit.id}`}><strong>{unit.label}</strong></Link>
                <span className="muted">{percent == null ? "Not started" : `${stats?.correct}/${stats?.attempted} · ${percent}%`}</span>
              </div>
              <div className="bar" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent ?? 0}>
                <span style={{ width: `${percent ?? 0}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
