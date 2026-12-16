"use client";

import { GraphBoard } from "@/components/graph-board";
import type { QuestionFeedback } from "@/lib/feedback";
import type { GraphAnswer } from "@/lib/graph/model";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

export function McqReview({
  choices,
  selectedIndex,
  correctIndex,
  explanation,
  choiceExplanations,
}: {
  choices: string[];
  selectedIndex: number | null;
  correctIndex: number;
  explanation: string;
  choiceExplanations: string[] | null;
}) {
  const correct = selectedIndex === correctIndex;
  return (
    <div className="feedback stack" role="status">
      <p className={correct ? "verdict good" : "verdict bad"}>{correct ? "Correct." : "Not quite."}</p>
      <ol className="option-review">
        {choices.map((choice, index) => {
          const isCorrect = index === correctIndex;
          const isPick = index === selectedIndex;
          const note = choiceExplanations?.[index];
          return (
            <li key={index} className={["option", isCorrect ? "is-correct" : "", isPick && !isCorrect ? "is-wrong" : ""].filter(Boolean).join(" ")}>
              <div className="option-head">
                <span className="option-letter" aria-hidden="true">{LETTERS[index] ?? index + 1}</span>
                <span className="option-text">{choice}</span>
              </div>
              <p className="option-tags">
                {isCorrect ? <span className="tag good">Correct answer</span> : null}
                {isPick ? <span className="tag">Your answer</span> : null}
              </p>
              {note ? <p className="option-note">{note}</p> : null}
            </li>
          );
        })}
      </ol>
      {!choiceExplanations ? <p>{explanation}</p> : null}
    </div>
  );
}

export function FeedbackView({
  feedback,
  choices,
  studentGraph,
}: {
  feedback: QuestionFeedback;
  choices?: string[];
  studentGraph?: GraphAnswer | null;
}) {
  if (feedback.kind === "mcq") {
    return (
      <McqReview
        choices={choices ?? []}
        selectedIndex={feedback.selectedIndex}
        correctIndex={feedback.correctIndex}
        explanation={feedback.explanation}
        choiceExplanations={feedback.choiceExplanations}
      />
    );
  }
  if (feedback.kind === "short") {
    return (
      <div className="feedback stack" role="status">
        <p className="verdict">Compare your answer with the model answer.</p>
        <div>
          <p className="kicker">Model answer</p>
          <p>{feedback.modelAnswer}</p>
        </div>
        <div>
          <p className="kicker">Key points</p>
          <ul className="rubric-list">{feedback.rubric.map((item, index) => <li key={index}>{item}</li>)}</ul>
        </div>
      </div>
    );
  }
  return (
    <div className="feedback stack" role="status">
      <p className={feedback.ok ? "verdict good" : "verdict bad"}>{feedback.ok ? "The graph matches." : "Here is the diagram next to one correct version."}</p>
      {feedback.criteria.map((criterion) => (
        <p key={criterion.id}>{criterion.ok ? "Right: " : "Check: "}{criterion.detail}</p>
      ))}
      {studentGraph ? (
        <>
          <h3>Your diagram</h3>
          <GraphBoard graph={feedback.graph} value={studentGraph} readOnly />
        </>
      ) : null}
      <h3>A correct diagram</h3>
      <GraphBoard graph={feedback.graph} value={feedback.solution} readOnly annotated />
      <p>{feedback.explanation}</p>
    </div>
  );
}
