import Link from "next/link";
import { redirect } from "next/navigation";
import { CreateClassForm } from "@/components/forms";
import { getCurrentUser } from "@/lib/auth";
import { listClassesForTeacher } from "@/lib/store";

export const metadata = { title: "Classes" };

export default async function TeachPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "teacher") redirect("/today");
  const classes = await listClassesForTeacher(user.id);
  const open = classes.filter((item) => !item.archived);
  const archived = classes.filter((item) => item.archived);
  return (
    <div className="stack">
      <header className="narrow">
        <p className="kicker">Teacher</p>
        <h1>Classes</h1>
        <p className="lede">A class keeps its join code across the year. Archive it when the term ends and open a new one next year.</p>
      </header>
      <div className="split two">
        <div className="stack">
          {open.map((item) => (
            <Link key={item.id} className="card" href={`/teach/${item.id}`}>
              <h2>{item.name}</h2>
              <p className="join-code">{item.joinCode}</p>
              <p className="muted">{item.schoolYear || "No school year set"}</p>
            </Link>
          ))}
          {open.length === 0 ? <p>No open class yet.</p> : null}
          {archived.length > 0 ? <h2>Archived</h2> : null}
          {archived.map((item) => (
            <Link key={item.id} className="card" href={`/teach/${item.id}`}>
              <h2>{item.name}</h2>
              <p className="muted">{item.schoolYear || "Archived"} · code {item.joinCode}</p>
            </Link>
          ))}
        </div>
        <CreateClassForm />
      </div>
    </div>
  );
}
