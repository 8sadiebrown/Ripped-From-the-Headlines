import type { AnswerSet, StoredQuestion } from "../questions";
import { geminiKey, geminiModel } from "./generate";

export type FeedbackItem = {
  questionId: string;
  summary: string;
  rubric: Array<{ criterion: string; met: boolean; note: string }>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function writeShortAnswerFeedback(questions: StoredQuestion[], answers: AnswerSet): Promise<FeedbackItem[]> {
  const key = geminiKey();
  if (!key) throw new Error("GEMINI_API_KEY is not set.");
  const shorts = questions.filter((question) => question.kind === "short");
  const payload = shorts.map((question) => ({
    questionId: question.id,
    prompt: question.prompt,
    modelAnswer: question.kind === "short" ? question.modelAnswer : "",
    rubric: question.kind === "short" ? question.rubric : [],
    studentAnswer: answers.shorts[question.id] ?? "",
  }));
  const prompt = `You are giving optional study feedback on short answers in an intro economics class.
Judge each answer only against its rubric and model answer. Do not invent facts, and do not assign a numeric grade.
The teacher's grade is the one that counts. Say that you are giving feedback, not a grade.
Return JSON: {"items":[{"questionId":"","summary":"","rubric":[{"criterion":"","met":true,"note":""}]}]}
Use the rubric criteria you were given. met is true only when the student answer actually covers that criterion.

${JSON.stringify(payload)}`;
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel())}:generateContent?key=${encodeURIComponent(key)}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
      }),
    },
  );
  const body = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    error?: { message?: string };
  };
  if (!response.ok) throw new Error(body.error?.message || "AI feedback is unavailable.");
  const text = body.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("\n") ?? "";
  const parsed = JSON.parse(text.replace(/```(?:json)?/gi, "").replace(/```/g, "")) as unknown;
  if (!isRecord(parsed) || !Array.isArray(parsed.items)) throw new Error("AI feedback came back in an unexpected shape.");
  const allowed = new Set(shorts.map((question) => question.id));
  const items: FeedbackItem[] = [];
  for (const item of parsed.items) {
    if (!isRecord(item) || typeof item.questionId !== "string" || !allowed.has(item.questionId)) continue;
    const summary = typeof item.summary === "string" ? item.summary.trim() : "";
    const rubric = Array.isArray(item.rubric)
      ? item.rubric.flatMap((entry) => {
          if (!isRecord(entry) || typeof entry.criterion !== "string") return [];
          return [{ criterion: entry.criterion, met: entry.met === true, note: typeof entry.note === "string" ? entry.note : "" }];
        })
      : [];
    if (summary) items.push({ questionId: item.questionId, summary, rubric });
  }
  if (items.length === 0) throw new Error("AI feedback did not include any comments.");
  return items;
}
