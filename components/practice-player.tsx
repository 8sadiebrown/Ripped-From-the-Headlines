"use client";

import { useState } from "react";
import { StoryHeader, StorySide, type StoryInfo } from "@/components/story-panel";
import { GraphBoard } from "@/components/graph-board";
import { McqReview } from "@/components/question-feedback";
import { emptyAnswer, type GraphAnswer, type PublicGraph } from "@/lib/graph/model";
import type { GradeResult } from "@/lib/graph/grade";
import type { PublicQuestion } from "@/lib/questions";

type Item = { key: string; question: PublicQuestion; story?: StoryInfo };

export function PracticePlayer({ unit, items }: { unit: string; items: Item[] }) {
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [graph, setGraph] = useState<GraphAnswer>(emptyAnswer());
  const [feedback, setFeedback] = useState<null | {
    correct: boolean;
    explanation: string;
    criteria?: GradeResult["criteria"];
    solution?: GraphAnswer;
    graph?: PublicGraph;
    correctIndex?: number;
    choiceExplanations?: string[] | null;
  }>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const item = items[index];

  if (!item) {
    return (
      <section className="card">
        <h2>Set complete</h2>
        <p>You answered {correctCount} of {items.length} correctly on this pass. Mastery uses your latest try on each question.</p>
        <a className="btn" href="/practice">Back to units</a>
      </section>
    );
  }

  async function submit() {
    setError(null);
    const question = item.question;
    if (question.kind === "mcq" && selected == null) {
      setError("Choose an answer.");
      return;
    }
    if (question.kind === "graph" && question.graph.marks.includes("e1") && !graph.e1) {
      setError("Mark E1, the original equilibrium.");
      return;
    }
    if (question.kind === "graph" && question.graph.marks.includes("e2") && !graph.e2) {
      setError("Mark E2, the new equilibrium.");
      return;
    }
    setPending(true);
    const response = await fetch("/api/practice", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        unit,
        key: item.key,
        answer: question.kind === "mcq" ? selected : graph,
      }),
    });
    const data = await response.json();
    setPending(false);
    if (!response.ok) {
      setError(data.message || "Could not check that answer.");
      return;
    }
    if (data.correct) setCorrectCount((count) => count + 1);
    setFeedback(data);
  }

  function next() {
    setFeedback(null);
    setSelected(null);
    setGraph(emptyAnswer());
    setError(null);
    setIndex((value) => value + 1);
  }

  const question = item.question;
  const story = item.story;
  const checkDisabled = pending || (question.kind === "mcq" && selected == null) || (question.kind === "graph" && (
    (question.graph.marks.includes("e1") && !graph.e1) ||
    (question.graph.marks.includes("e2") && !graph.e2) ||
    (question.graph.tools.includes("floor") && graph.floor == null) ||
    (question.graph.tools.includes("ceiling") && graph.ceiling == null) ||
    (question.graph.tools.includes("quota") && graph.quota == null) ||
    (question.graph.tools.includes("tax") && graph.tax == null)
  ));
  return (
    <div className={story ? "play-layout with-side" : "play-layout"}>
    <section className="stack narrow play-main">
      {story ? <StoryHeader story={story} /> : null}
      <p className="stepper"><span>Question {index + 1} of {items.length}</span><span>{correctCount} correct so far</span></p>
      <article className="card stack">
        {question.kind === "mcq" && !feedback ? (
          <fieldset className="choices">
            <legend>{question.prompt}</legend>
            {question.choices.map((choice, choiceIndex) => (
              <label className="choice" key={choice}>
                <input type="radio" name="practice" checked={selected === choiceIndex} onChange={() => setSelected(choiceIndex)} />
                <span>{choice}</span>
              </label>
            ))}
          </fieldset>
        ) : null}
        {question.kind === "mcq" && feedback ? <h2>{question.prompt}</h2> : null}
        {question.kind === "graph" && !feedback ? (
          <>
            <h2>{question.prompt}</h2>
            <GraphBoard graph={question.graph} value={graph} onChange={feedback ? undefined : setGraph} readOnly={!!feedback} />
          </>
        ) : null}
        {error ? <p className="error" role="alert">{error}</p> : null}
        {feedback && question.kind === "mcq" ? (
          <McqReview
            choices={question.choices}
            selectedIndex={selected}
            correctIndex={feedback.correctIndex ?? -1}
            explanation={feedback.explanation}
            choiceExplanations={feedback.choiceExplanations ?? null}
          />
        ) : null}
        {feedback && question.kind === "graph" ? (
          <div className={feedback.correct ? "banner" : "error"} role="status">
            <strong>{feedback.correct ? "Correct." : "Not quite."}</strong>
            <p>{feedback.explanation}</p>
            {feedback.criteria?.map((criterion) => (
              <p key={criterion.id}>{criterion.ok ? "Right: " : "Check: "}{criterion.detail}</p>
            ))}
          </div>
        ) : null}
        {feedback?.solution && feedback.graph ? (
          <div>
            <h3>Your diagram</h3>
            <GraphBoard graph={question.kind === "graph" ? question.graph : feedback.graph} value={graph} readOnly />
            <h3>A correct diagram</h3>
            <GraphBoard graph={feedback.graph} value={feedback.solution} readOnly annotated />
          </div>
        ) : null}
        <div className="row">
          {feedback ? <button type="button" className="btn primary" onClick={next}>Next</button> : <button type="button" className="btn primary" onClick={submit} disabled={checkDisabled}>{pending ? "Checking…" : "Check"}</button>}
        </div>
      </article>
    </section>
    {story ? <StorySide story={story} /> : null}
    </div>
  );
}
