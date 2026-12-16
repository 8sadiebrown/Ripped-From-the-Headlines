"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { GraphBoard } from "@/components/graph-board";
import { emptyAnswer, type GraphAnswer } from "@/lib/graph/model";
import type { PublicQuestion } from "@/lib/questions";
import { unitLabel } from "@/lib/units";

type Mode = "official" | "redo" | "extra";

export function Player({
  assignmentId,
  mode,
  headline,
  sourceName,
  sourceUrl,
  summary,
  units,
  questions,
  isSeed,
  dateLabel,
}: {
  assignmentId: string;
  mode: Mode;
  headline: string;
  sourceName: string;
  sourceUrl: string;
  summary: string;
  units: string[];
  questions: PublicQuestion[];
  isSeed: boolean;
  dateLabel: string;
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [shorts, setShorts] = useState<Record<string, string>>({});
  const [mcq, setMcq] = useState<Record<string, number>>({});
  const [graphs, setGraphs] = useState<Record<string, GraphAnswer>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const total = questions.length + 1;
  const question = step > 0 ? questions[step - 1] : null;

  const graphValue = useMemo(() => {
    if (!question || question.kind !== "graph") return emptyAnswer();
    return graphs[question.id] ?? emptyAnswer();
  }, [graphs, question]);

  function ready(): string | null {
    if (!question) return null;
    if (question.kind === "short" && !(shorts[question.id] ?? "").trim()) return "Write an answer before continuing.";
    if (question.kind === "mcq" && mcq[question.id] == null) return "Choose an answer before continuing.";
    if (question.kind === "graph") {
      const answer = graphs[question.id] ?? emptyAnswer();
      if (question.graph.marks.includes("e1") && !answer.e1) return "Mark E1, the original equilibrium.";
      if (question.graph.marks.includes("e2") && !answer.e2) return "Mark E2, the new equilibrium.";
      if (question.graph.tools.includes("floor") && answer.floor == null) return "Place a price floor.";
      if (question.graph.tools.includes("ceiling") && answer.ceiling == null) return "Place a price ceiling.";
      if (question.graph.tools.includes("quota") && answer.quota == null) return "Place a quota.";
      if (question.graph.tools.includes("tax") && answer.tax == null) return "Add the wedge.";
    }
    return null;
  }

  async function finish() {
    const problem = ready();
    if (problem) {
      setError(problem);
      return;
    }
    setPending(true);
    setError(null);
    const response = await fetch("/api/play", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ assignmentId, mode, answers: { shorts, mcq, graphs } }),
    });
    const data = (await response.json()) as { message?: string; playId?: string };
    if (!response.ok || !data.playId) {
      setError(data.message || "Could not save this attempt.");
      setPending(false);
      return;
    }
    router.push(`/results/${data.playId}`);
    router.refresh();
  }

  function next() {
    const problem = ready();
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    if (step === questions.length) {
      void finish();
      return;
    }
    setStep((value) => value + 1);
  }

  return (
    <article className="narrow stack">
      <header>
        <p className="kicker">{mode === "extra" ? "Extra practice" : mode === "redo" ? "Redo" : "Today's headline"}</p>
        <h1 className="headline">{headline}</h1>
        <p className="muted">{dateLabel} · <a href={sourceUrl} target="_blank" rel="noreferrer">{sourceName}</a></p>
      </header>
      {isSeed ? <p className="banner">Sample edition. This assignment is built from a real past news event and labeled as seed content. It is here so the class can be demonstrated without an API key.</p> : null}
      {mode === "redo" ? <p className="banner">This redo is for practice. It does not change the score or the streak from your first finish.</p> : null}
      {mode === "extra" ? <p className="banner">Extra practice is kept separate from today's headline. It does not change your streak.</p> : null}
      <p className="stepper"><span>{step === 0 ? "The story" : `Question ${step} of ${questions.length}`}</span><span>{step + 1} / {total}</span></p>
      {step === 0 ? (
        <section className="card">
          <ul className="chips">{units.map((unit) => <li className="chip" key={unit}>{unitLabel(unit)}</li>)}</ul>
          {summary.split("\n").map((paragraph) => <p key={paragraph.slice(0, 24)}>{paragraph}</p>)}
        </section>
      ) : null}
      {question?.kind === "short" ? (
        <section className="card">
          <p className="kicker">{question.section === "comprehension" ? "Comprehension" : "Analysis"}</p>
          <label className="field">
            <span>{question.prompt}</span>
            <textarea value={shorts[question.id] ?? ""} onChange={(event) => setShorts({ ...shorts, [question.id]: event.target.value })} />
          </label>
        </section>
      ) : null}
      {question?.kind === "mcq" ? (
        <section className="card">
          <p className="kicker">Multiple choice</p>
          <fieldset className="choices">
            <legend>{question.prompt}</legend>
            {question.choices.map((choice, index) => (
              <label className="choice" key={choice}>
                <input type="radio" name={question.id} checked={mcq[question.id] === index} onChange={() => setMcq({ ...mcq, [question.id]: index })} />
                <span>{choice}</span>
              </label>
            ))}
          </fieldset>
        </section>
      ) : null}
      {question?.kind === "graph" ? (
        <section className="card stack">
          <p className="kicker">Graph</p>
          <h2>{question.prompt}</h2>
          <GraphBoard
            graph={question.graph}
            value={graphValue}
            onChange={(next) => setGraphs({ ...graphs, [question.id]: next })}
          />
        </section>
      ) : null}
      {error ? <p className="error" role="alert">{error}</p> : null}
      <div className="row">
        {step > 0 ? <button type="button" className="btn" onClick={() => { setError(null); setStep((value) => value - 1); }}>Back</button> : null}
        <button type="button" className="btn primary" onClick={next} disabled={pending}>
          {pending ? "Saving…" : step === questions.length ? "Finish" : "Next"}
        </button>
      </div>
    </article>
  );
}
