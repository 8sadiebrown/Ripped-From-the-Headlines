import { notFound, redirect } from "next/navigation";
import { PracticePlayer } from "@/components/practice-player";
import { getCurrentUser } from "@/lib/auth";
import { toPublicQuestion } from "@/lib/questions";
import { bankForUnit } from "@/lib/practice-bank";
import { questionsFromArchive } from "@/lib/store";
import { isUnitId, unitLabel } from "@/lib/units";

export async function generateMetadata({ params }: { params: Promise<{ unit: string }> }) {
  const { unit } = await params;
  return { title: isUnitId(unit) ? unitLabel(unit) : "Practice" };
}

export default async function UnitPracticePage({ params }: { params: Promise<{ unit: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { unit } = await params;
  if (!isUnitId(unit)) notFound();
  const bank = bankForUnit(unit).map((question) => ({ key: `bank:${question.id}`, question: toPublicQuestion(question) }));
  const archive = (await questionsFromArchive(unit)).map((item) => ({
    key: `archive:${item.assignmentId}:${item.question.id}`,
    question: toPublicQuestion(item.question),
    story: {
      headline: item.story.headline,
      summary: item.story.summary,
      sourceName: item.story.sourceName,
      sourceUrl: item.story.sourceUrl,
      dateLabel: "From the news",
    },
  }));
  const graphs = [...bank, ...archive].filter((item) => item.question.kind === "graph");
  const rest = [...bank, ...archive].filter((item) => item.question.kind !== "graph");
  return (
    <div className="stack">
      <header>
        <p className="kicker">Practice</p>
        <h1>{unitLabel(unit)}</h1>
      </header>
      <PracticePlayer unit={unit} items={[...rest, ...graphs]} />
    </div>
  );
}
