"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type EditQuestion = {
  id: string;
  kind: "short" | "mcq" | "graph";
  prompt: string;
  modelAnswer?: string;
  rubric?: string[];
  choices?: string[];
  correctIndex?: number;
  explanation?: string;
};

export function EditForm({
  classId,
  day,
  assignmentId,
  headline,
  summary,
  questions,
  options,
}: {
  classId: string;
  day: string;
  assignmentId: string;
  headline: string;
  summary: string;
  questions: EditQuestion[];
  options: Array<{ id: string; headline: string; label: string }>;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [swapId, setSwapId] = useState(assignmentId);

  async function send(body: unknown) {
    setPending(true);
    setError(null);
    const response = await fetch("/api/teach/day", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json().catch(() => ({}))) as { message?: string };
    setPending(false);
    if (!response.ok) {
      setError(data.message || "Could not save.");
      return;
    }
    router.refresh();
  }

  async function onEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const edited = questions.map((question) => {
      const prompt = String(form.get(`prompt-${question.id}`) ?? question.prompt);
      if (question.kind === "short") {
        const rubric = String(form.get(`rubric-${question.id}`) ?? "").split("\n").map((line) => line.trim()).filter(Boolean);
        return { ...question, prompt, modelAnswer: String(form.get(`model-${question.id}`) ?? ""), rubric };
      }
      if (question.kind === "mcq") {
        return {
          ...question,
          prompt,
          choices: [0, 1, 2, 3].map((index) => String(form.get(`choice-${question.id}-${index}`) ?? "")),
          correctIndex: Number(form.get(`correct-${question.id}`) ?? 0),
          explanation: String(form.get(`explain-${question.id}`) ?? ""),
        };
      }
      return { ...question, prompt };
    });
    await send({
      action: "edit",
      classId,
      day,
      headline: form.get("headline"),
      summary: form.get("summary"),
      questions: edited,
    });
  }

  return (
    <div className="stack">
      <form className="card stack" onSubmit={(event) => { event.preventDefault(); void send({ action: "swap", classId, day, assignmentId: swapId }); }}>
        <h2>Swap the story</h2>
        <label className="field">
          <span>Use another stored assignment for this class today</span>
          <select value={swapId} onChange={(event) => setSwapId(event.target.value)}>
            {options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
          </select>
        </label>
        <div className="row">
          <button className="btn primary" type="submit" disabled={pending}>Swap</button>
          <button className="btn" type="button" disabled={pending} onClick={() => void send({ action: "clear", classId, day })}>Use the shared daily edition</button>
        </div>
      </form>
      <form className="card stack" onSubmit={onEdit}>
        <h2>Edit the wording</h2>
        <p className="muted">Graph tasks stay attached to their original curves so they can still be graded. You can rewrite the prompt.</p>
        <label className="field"><span>Headline</span><input name="headline" type="text" defaultValue={headline} required /></label>
        <label className="field"><span>Summary</span><textarea name="summary" defaultValue={summary} required /></label>
        {questions.map((question) => (
          <fieldset key={question.id} className="stack">
            <legend>{question.kind}</legend>
            <label className="field"><span>Prompt</span><textarea name={`prompt-${question.id}`} defaultValue={question.prompt} /></label>
            {question.kind === "short" ? (
              <>
                <label className="field"><span>Model answer</span><textarea name={`model-${question.id}`} defaultValue={question.modelAnswer} /></label>
                <label className="field"><span>Rubric, one criterion per line</span><textarea name={`rubric-${question.id}`} defaultValue={(question.rubric ?? []).join("\n")} /></label>
              </>
            ) : null}
            {question.kind === "mcq" ? (
              <>
                {(question.choices ?? []).map((choice, index) => (
                  <label className="field" key={index}><span>Choice {index + 1}</span><input type="text" name={`choice-${question.id}-${index}`} defaultValue={choice} /></label>
                ))}
                <label className="field">
                  <span>Correct choice</span>
                  <select name={`correct-${question.id}`} defaultValue={question.correctIndex ?? 0}>
                    <option value={0}>1</option><option value={1}>2</option><option value={2}>3</option><option value={3}>4</option>
                  </select>
                </label>
                <label className="field"><span>Explanation</span><textarea name={`explain-${question.id}`} defaultValue={question.explanation} /></label>
              </>
            ) : null}
          </fieldset>
        ))}
        {error ? <p className="error" role="alert">{error}</p> : null}
        <button className="btn primary" type="submit" disabled={pending}>{pending ? "Saving…" : "Save edits for this class"}</button>
      </form>
    </div>
  );
}
