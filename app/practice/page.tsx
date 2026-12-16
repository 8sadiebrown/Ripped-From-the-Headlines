import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { bankForUnit } from "@/lib/practice-bank";
import { masteryFor } from "@/lib/store";
import { UNITS } from "@/lib/units";

export const metadata = { title: "Practice" };

export default async function PracticePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const mastery = new Map((await masteryFor(user.id)).map((item) => [item.unit, item]));
  return (
    <div className="narrow stack">
      <header>
        <p className="kicker">Practice</p>
        <h1>By unit</h1>
        <p className="lede">The units follow the course notes: supply and demand through monopoly power, then recessions, the Fed, and fiscal policy. Micro graphs ask you to mark E1 and E2. Macro units are multiple choice only. Feedback is immediate, and mastery follows your latest try on each question.</p>
      </header>
      <ul className="day-list">
        {UNITS.map((unit) => {
          const stats = mastery.get(unit.id);
          const total = bankForUnit(unit.id).length;
          const percent = stats && stats.attempted ? Math.round((stats.correct / stats.attempted) * 100) : null;
          return (
            <li key={unit.id}>
              <Link className="card" href={`/practice/${unit.id}`}>
                <div className="spread">
                  <strong>{unit.label}</strong>
                  <span className="muted">{percent == null ? "Not started" : `${percent}% of ${stats?.attempted} tried`}</span>
                </div>
                <div className="bar" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent ?? 0} aria-label={`${unit.label} mastery`}>
                  <span style={{ width: `${percent ?? 0}%` }} />
                </div>
                <p className="muted">{total} core questions, plus archive items when this unit has been in the news.</p>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
