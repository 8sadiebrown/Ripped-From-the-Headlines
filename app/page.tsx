import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { SEEDS } from "@/lib/seed-data";

export default async function HomePage() {
  const user = await getCurrentUser();
  if (user?.role === "teacher") redirect("/teach");
  if (user) redirect("/today");
  const sample = SEEDS[0];
  return (
    <div className="narrow">
      <header className="mast">
        <hr className="rule" />
        <p className="kicker">Intro economics</p>
        <h1>Ripped From the Headlines</h1>
        <p className="lede">One news story a day, with the graphs and questions an intro micro and macro course actually asks. Read it, shift the curves, and keep a streak.</p>
      </header>
      <div className="row">
        <Link className="btn primary" href="/register">Create account</Link>
        <Link className="btn" href="/login">Log in</Link>
      </div>
      <article className="card" style={{ marginTop: "1.25rem" }}>
        <p className="kicker">Sample edition</p>
        <h2>{sample.headline}</h2>
        <p className="muted">{sample.sourceName}</p>
        <p>{sample.summary}</p>
        <p className="muted">Seed content from a real Bureau of Labor Statistics release, so the app works before any API key is added.</p>
      </article>
    </div>
  );
}
