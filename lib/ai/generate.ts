import { validateModelOutput, type BuiltAssignment } from "./validate";
import { MACRO_UNITS, MICRO_UNITS, type CourseFocus } from "../units";

export function geminiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  return key ? key : null;
}

export const GEMINI_DEFAULT_MODEL = "gemini-3.5-flash-lite";
export const GEMINI_FALLBACK_MODEL = "gemini-3.1-flash-lite";

export function geminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || GEMINI_DEFAULT_MODEL;
}

const MICRO_LIST = MICRO_UNITS.join(", ");
const MACRO_LIST = MACRO_UNITS.join(", ");

function promptFor(
  article: { title: string; source: string; text: string },
  focus: CourseFocus,
  errors?: string[],
): string {
  const focusRules =
    focus === "micro"
      ? `This edition is MICRO. Set focus to "micro". Use only these units: ${MICRO_LIST}.
Use Thomas More Smith's wording. Demand is willing and able at all prices. Quantity demand is one point on the curve. A price change changes quantity demand, not demand. A shift has an exogenous lever: income, tastes, expectations, population, or the price of a complement or substitute. Supply and quantity supply work the same way. Equilibrium is where quantity demand equals quantity supply.
A price ceiling is a legal maximum and binds below equilibrium, causing a shortage (quantity demand minus quantity supply). A price floor is a legal minimum and binds above equilibrium, causing a surplus. A supply quota is a legal maximum quantity.
Elasticity is percent change in quantity over percent change in price, almost always in absolute value. Cross-price elasticity is negative for complements and positive for substitutes. Income elasticity is negative for inferior goods and positive for normal goods.
A competitive firm is a price taker: P = MR is horizontal, and it produces where MR = MC. It shuts down in the short run if price is below average variable cost. A monopolist also sets MR = MC but reads price off demand, so price is above marginal revenue. Monopolistic competition looks like that until entry makes demand tangent to long-run average total cost and economic profit is zero. Monopoly power uses the Lerner index, first-, second-, and third-degree price discrimination, and the Herfindahl-Hirschman index.
graph is required. graphType is "market", "competition", or "monopoly".
On a market diagram the curves are demand and supply. On competition the draggable curve is mc. On monopoly the draggable curves are demand and mc.
shifts is an array of {curve, direction} with direction "left" or "right".
floor, ceiling, and quota are "binding", "nonbinding", or null, and only on a market diagram.
tax is "present" or null, and only on a market diagram. Use it for a per-unit tax or a tariff wedge.
The graph object has: prompt (what the student should show on the diagram), explanation (the correct diagram in words), graphType, shifts, floor, ceiling, quota, tax, and markEquilibrium. prompt and explanation are required.
markEquilibrium is true. The student marks E1 at the original intersection and, after a shift or a wedge, E2 at the new intersection.
Do not assign a production possibilities frontier, AD/AS, a money market, loanable funds, or a Phillips curve.`
      : `This edition is MACRO. Set focus to "macro". Use only these units: ${MACRO_LIST}.
Set graph to null. Do not ask students to draw, sketch, or shift any curve.
Stay inside Smith's macro chapters. A recession is the NBER's significant decline in activity from peak to trough, more than a few months. GDP is the value of final goods and services. The unemployment rate is unemployed divided by the labor force. Inflation is the percent change in the CPI. Real values are nominal values divided by the CPI, times 100.
The Fed's mandate is maximum employment, stable prices, and moderate long-term interest rates. Its tool here is open-market operations. Fiscal policy is government spending and taxes, including the balanced-budget multiplier.
Questions are conceptual and about policy: what this means for the economy, what the Federal Reserve should do and why, what fiscal policy should do, and the effects on inflation, unemployment, GDP, and interest rates.
Use multiple choice with explanations and short answers with model answers and rubrics. Do not mention diagrams.`;

  return `You write a college intro economics assignment in the style of "Ripped From the Headlines."
Use ONLY facts that appear in the article. Do not invent numbers, dates, names, or events.
If the story cannot support a ${focus} assignment without leaving the article, set onTopic to false and leave the other fields empty.

${focusRules}

Article source: ${article.source}
Article title: ${article.title}
Article text:
"""
${article.text.slice(0, 7000)}
"""

Return a JSON object with exactly these fields:
- onTopic: boolean
- focus: "${focus}"
- rejectReason: string, only if onTopic is false
- headline: string, no new numbers
- summary: 80 to 900 characters, neutral plain English in your own words, keeping every real number you use exactly as the article states it
- units: 1 to 4 ids from the ${focus} list above
- factsUsed: at least two short exact quotes from the article that the summary relies on
- comprehension: 2 or 3 objects {prompt, modelAnswer} checking that the student read the story
- analysis: 3 to 5 objects {prompt, modelAnswer, rubric} where rubric is an array of at least 2 criteria
- graph: the graph object described above (with prompt and explanation), or null when focus is macro
- multipleChoice: 3 to 5 objects {prompt, choices, correctIndex, explanation}. choices has exactly 4 strings. correctIndex is 0, 1, 2, or 3.
  Each multipleChoice object also has choiceExplanations: exactly 4 short strings, one per choice in the same order. For the correct choice, say why it is right. For each wrong choice, say why it is wrong. One or two sentences each.

Do not put any number in the headline, summary, prompts, choices, explanations, or model answers unless that same number appears in the article.
Do not copy a whole paragraph from the article into the summary.
${errors?.length ? `\nThe previous draft was rejected:\n- ${errors.join("\n- ")}\nFix those problems. If you cannot stay faithful to the article, set onTopic to false.` : ""}`;
}

/** Models to try in order: the GEMINI_MODEL override (or the default), then the fallback if it differs. */
export function geminiModelChain(): string[] {
  const primary = geminiModel();
  return primary === GEMINI_FALLBACK_MODEL ? [primary] : [primary, GEMINI_FALLBACK_MODEL];
}

export class GeminiCallError extends Error {}

const MODEL_TIMEOUT_MS = 25_000;

type GeminiPayload = {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>;
  error?: { message?: string };
};

async function callGeminiModel(
  model: string,
  key: string,
  prompt: string,
  generationConfig: Record<string, unknown>,
): Promise<string> {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig,
      }),
    },
  );
  const payload = (await response.json().catch(() => ({}))) as GeminiPayload;
  if (!response.ok) {
    throw new GeminiCallError(payload.error?.message || `Gemini request failed (${response.status})`);
  }
  const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("\n").trim();
  if (!text) throw new GeminiCallError("Gemini returned an empty response.");
  return text;
}

/** Calls Gemini with the chosen model, and falls back to gemini-3.1-flash-lite if that call errors. */
export async function callGemini(prompt: string, generationConfig: Record<string, unknown>): Promise<string> {
  const key = geminiKey();
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  let lastError: unknown = null;
  for (const model of geminiModelChain()) {
    try {
      return await callGeminiModel(model, key, prompt, generationConfig);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new GeminiCallError("Gemini request failed.");
}

async function callModel(prompt: string): Promise<string> {
  return callGemini(prompt, {
    temperature: 0.3,
    responseMimeType: "application/json",
  });
}

/** Pulls a JSON object out of a model reply: code fences, leading prose, trailing commas. */
export function extractJson(text: string): unknown {
  let body = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try {
    return JSON.parse(body);
  } catch {
    // fall through to repair
  }
  const first = body.indexOf("{");
  const last = body.lastIndexOf("}");
  if (first >= 0 && last > first) body = body.slice(first, last + 1);
  const noTrailingCommas = body.replace(/,\s*([}\]])/g, "$1");
  return JSON.parse(noTrailingCommas);
}

async function repairJson(broken: string): Promise<unknown> {
  const fixed = await callGemini(
    `The text below was meant to be one JSON object but does not parse. Return the same content as strictly valid JSON, with no commentary and no code fences.\n\n${broken.slice(0, 20000)}`,
    { temperature: 0, responseMimeType: "application/json" },
  );
  return extractJson(fixed);
}

export type GenerateOutcome =
  | { ok: true; value: BuiltAssignment }
  | { ok: false; reason: string; offTopic: boolean; transient: boolean };

export async function generateAssignmentFromArticle(
  article: { title: string; source: string; text: string },
  focus: CourseFocus,
): Promise<GenerateOutcome> {
  let errors: string[] | undefined;
  let transient = false;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let rawText = "";
    try {
      rawText = await callModel(promptFor(article, focus, errors));
    } catch (error) {
      // Every model in the chain failed: a service problem, not a problem with this story.
      const message = error instanceof Error ? error.message : "Gemini request failed.";
      return { ok: false, reason: message, offTopic: false, transient: true };
    }
    let parsed: unknown;
    try {
      parsed = extractJson(rawText);
    } catch {
      try {
        parsed = await repairJson(rawText);
      } catch (error) {
        errors = [error instanceof Error ? `The reply was not valid JSON: ${error.message}` : "The reply was not valid JSON."];
        transient = error instanceof GeminiCallError;
        continue;
      }
    }
    try {
      const validated = validateModelOutput(parsed, article.text);
      if (validated.ok && validated.value.focus !== focus) {
        errors = [`focus must be ${focus}.`];
        continue;
      }
      if (validated.ok) return { ok: true, value: validated.value };
      if (validated.offTopic) return { ok: false, reason: "Story is off topic for intro economics.", offTopic: true, transient: false };
      errors = validated.errors;
      transient = false;
    } catch (error) {
      errors = [error instanceof Error ? error.message : "Could not read the model response."];
    }
  }
  return {
    ok: false,
    reason: errors?.join(" ") || "The draft did not match the assignment schema.",
    offTopic: false,
    transient,
  };
}
