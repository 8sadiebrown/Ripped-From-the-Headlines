import { validateModelOutput, type BuiltAssignment } from "./validate";
import { MACRO_UNITS, MICRO_UNITS, type CourseFocus } from "../units";

export function geminiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  return key ? key : null;
}

export function geminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash-lite";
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
- graph: the graph object described above, or null when focus is macro
- multipleChoice: 3 to 5 objects {prompt, choices, correctIndex, explanation}. choices has exactly 4 strings. correctIndex is 0, 1, 2, or 3.

Do not put any number in the headline, summary, prompts, choices, explanations, or model answers unless that same number appears in the article.
Do not copy a whole paragraph from the article into the summary.
${errors?.length ? `\nThe previous draft was rejected:\n- ${errors.join("\n- ")}\nFix those problems. If you cannot stay faithful to the article, set onTopic to false.` : ""}`;
}

function extractJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  return JSON.parse(trimmed);
}

async function callModel(prompt: string): Promise<string> {
  const key = geminiKey();
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  const model = geminiModel();
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.3, responseMimeType: "application/json" },
      }),
    },
  );
  const payload = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    error?: { message?: string };
  };
  if (!response.ok) {
    throw new Error(payload.error?.message || `Gemini request failed (${response.status})`);
  }
  const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("\n").trim();
  if (!text) throw new Error("Gemini returned an empty assignment.");
  return text;
}

export async function generateAssignmentFromArticle(
  article: { title: string; source: string; text: string },
  focus: CourseFocus,
): Promise<{ ok: true; value: BuiltAssignment } | { ok: false; reason: string; offTopic: boolean }> {
  let errors: string[] | undefined;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let rawText = "";
    try {
      rawText = await callModel(promptFor(article, focus, errors));
      const parsed = extractJson(rawText);
      const validated = validateModelOutput(parsed, article.text);
      if (validated.ok && validated.value.focus !== focus) {
        errors = [`focus must be ${focus}.`];
        continue;
      }
      if (validated.ok) return { ok: true, value: validated.value };
      if (validated.offTopic) return { ok: false, reason: "Story is off topic for intro economics.", offTopic: true };
      errors = validated.errors;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not read the model response.";
      errors = [message];
    }
  }
  return { ok: false, reason: errors?.join(" ") || "The draft did not match the assignment schema.", offTopic: false };
}
