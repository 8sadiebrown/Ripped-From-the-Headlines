"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { GraphBoard } from "@/components/graph-board";
import { StoryHeader, StorySide } from "@/components/story-panel";
import { emptyAnswer, type GraphAnswer } from "@/lib/graph/model";
import type { PublicQuestion } from "@/lib/questions";
import { unitLabel } from "@/lib/units";

type Mode = "official" | "redo" | "extra";

export function Player({
  assignmentId,
  mode,
  day = null,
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
  day?: string | null;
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
  const story = { headline, summary, sourceName, sourceUrl, dateLabel };

  const graphValue = useMemo(() => {
    if (!question || question.kind !== "graph") return emptyAnswer();
    return graphs[question.id] ?? emptyAnswer();
  }, [graphs, question]);

  function problemFor(item: PublicQuestion): string | null {
    if (item.kind === "short" && !(shorts[item.id] ?? "").trim()) return "Write an answer before continuing.";
    if (item.kind === "mcq" && mcq[item.id] == null) return "Choose an answer before continuing.";
    if (item.kind === "graph") {
      const answer = graphs[item.id] ?? emptyAnswer();
      if (item.graph.marks.includes("e1") && !answer.e1) return "Mark E1, the original equilibrium.";
      if (item.graph.marks.includes("e2") && !answer.e2) return "Mark E2, the new equilibrium.";
      if (item.graph.tools.includes("floor") && answer.floor == null) return "Place a price floor.";
      if (item.graph.tools.includes("ceiling") && answer.ceiling == null) return "Place a price ceiling.";
      if (item.graph.tools.includes("quota") && answer.quota == null) return "Place a quota.";
      if (item.graph.tools.includes("tax") && answer.tax == null) return "Add the wedge.";
    }
    return null;
  }

  function answered(index: number): boolean {
    return problemFor(questions[index]) == null;
  }

  // The first unanswered question (0-based). Questions up to and including it can be opened.
  let firstOpen = questions.findIndex((_, index) => !answered(index));
  if (firstOpen === -1) firstOpen = questions.length - 1;
  const allAnswered = questions.every((_, index) => answered(index));
  const currentAnswered = !question || problemFor(question) == null;
  const isLast = step === questions.length;

  function goTo(nextStep: number) {
    setError(null);
    setStep(nextStep);
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
  }

  async function finish() {
    const missing = questions.findIndex((item) => problemFor(item) != null);
    if (missing !== -1) {
      setError(problemFor(questions[missing]));
      setStep(missing + 1);
      return;
    }
    setPending(true);
    setError(null);
    const response = await fetch("/api/play", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ assignmentId, mode, day, answers: { shorts, mcq, graphs } }),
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
    if (question) {
      const problem = problemFor(question);
      if (problem) {
        setError(problem);
        return;
      }
    }
    setError(null);
    if (isLast) {
      void finish();
      return;
    }
    goTo(step + 1);
  }

  const nextDisabled = pending || (question != null && !currentAnswered) || (isLast && !allAnswered);

  return (
    <div className={step > 0 ? "play-layout with-side" : "play-layout"}>
      <article className="narrow stack play-main">
        {step === 0 ? (
          <header>
            <p className="kicker">{mode === "extra" ? "Extra practice" : mode === "redo" ? "Redo" : "Today's headline"}</p>
            <h1 className="headline">{headline}</h1>
            <p className="muted">{dateLabel} · <a href={sourceUrl} target="_blank" rel="noreferrer">{sourceName}</a></p>
          </header>
        ) : (
          <StoryHeader story={story} />
        )}
        {step === 0 && isSeed ? <p className="banner">Sample edition. This assignment is built from a real past news event and labeled as seed content. It is here so the class can be demonstrated without an API key.</p> : null}
        {step === 0 && mode === "redo" ? <p className="banner">This redo is for practice. It does not change the score or the streak from your first finish.</p> : null}
        {step === 0 && mode === "extra" ? <p className="banner">Extra practice is kept separate from today's headline. It does not change your streak.</p> : null}
        <p className="stepper"><span>{step === 0 ? "The story" : `Question ${step} of ${questions.length}`}</span><span>{step + 1} / {total}</span></p>
        {step > 0 ? (
          <nav aria-label="Questions">
            <ol className="qnav">
              {questions.map((item, index) => {
                const reachable = index <= firstOpen || answered(index);
                const done = answered(index);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={done ? "done" : undefined}
                      aria-current={step === index + 1 ? "step" : undefined}
                      aria-label={`Question ${index + 1}${done ? ", answered" : reachable ? "" : ", locked until earlier questions are answered"}`}
                      disabled={!reachable || pending}
                      onClick={() => goTo(index + 1)}
                    >
                      {index + 1}
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
        ) : null}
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
        {question && !currentAnswered ? <p className="qnav-hint">{problemFor(question)} Then you can move on.</p> : null}
        {isLast && currentAnswered && !allAnswered ? <p className="qnav-hint">Answer question {firstOpen + 1} before finishing.</p> : null}
        <div className="row">
          {step > 0 ? <button type="button" className="btn" onClick={() => goTo(step - 1)}>Back</button> : null}
          <button type="button" className="btn primary" onClick={next} disabled={nextDisabled}>
            {pending ? "Saving…" : isLast ? "Finish" : "Next"}
          </button>
        </div>
      </article>
      {step > 0 ? <StorySide story={story} /> : null}
    </div>
  );
}
