import {
  CURVES,
  type CurveId,
  type GraphSpec,
  type GraphType,
  curvesFor,
  defaultAxis,
  isCurveId,
  isGraphType,
} from "../graph/model";
import type { GraphQuestion, McqQuestion, ShortQuestion, StoredQuestion } from "../questions";
import { isMacroUnit, isMicroUnit, isUnitId, type CourseFocus, type UnitId } from "../units";

const STUDENT_GRAPH_TYPES = new Set(["market", "competition", "monopoly"]);

export type BuiltAssignment = {
  headline: string;
  summary: string;
  units: UnitId[];
  focus: CourseFocus;
  questions: StoredQuestion[];
};

export type ValidationResult =
  | { ok: true; value: BuiltAssignment }
  | { ok: false; errors: string[]; offTopic: boolean };

const TOP_KEYS = new Set([
  "onTopic",
  "focus",
  "headline",
  "summary",
  "units",
  "factsUsed",
  "comprehension",
  "analysis",
  "graph",
  "multipleChoice",
  "rejectReason",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | null {
  return typeof value === "string" ? value.trim() : null;
}

export function significantNumbers(text: string): string[] {
  const found: string[] = [];
  const pattern = /\$?\d[\d,]*(?:\.\d+)?(?:\s*(?:percent|%))?/gi;
  for (const match of text.matchAll(pattern)) {
    const raw = match[0];
    const hasMarker = /[$,%]/.test(raw) || /percent/i.test(raw) || raw.includes(".") || raw.includes(",");
    const numeric = raw.replace(/percent/i, "").replace(/[$,%\s,]/g, "");
    const value = Number(numeric);
    const whole = numeric.split(".")[0]?.replace(/^0+/, "") || "0";
    if (hasMarker || whole.length >= 3 || (Number.isFinite(value) && value >= 10)) found.push(raw);
  }
  return found;
}

export function numberValue(raw: string): number | null {
  const numeric = raw.replace(/percent/gi, "").replace(/[$,%\s,]/g, "");
  const value = Number(numeric);
  return Number.isFinite(value) ? value : null;
}

function supportedNumbers(article: string): number[] {
  return significantNumbers(article)
    .map((raw) => numberValue(raw))
    .filter((value): value is number => value != null);
}

function unsupportedNumbers(text: string, supported: number[]): string[] {
  const bad: string[] = [];
  for (const raw of significantNumbers(text)) {
    const value = numberValue(raw);
    if (value == null) continue;
    const ok = supported.some((item) => Math.abs(item - value) < 1e-6);
    if (!ok) bad.push(raw.trim());
  }
  return bad;
}

function squeeze(text: string): string {
  return text.replace(/\s+/g, " ").trim().toLowerCase();
}

function cleanId(prefix: string, index: number): string {
  return `${prefix}-${index + 1}`;
}

export function validateModelOutput(raw: unknown, articleText: string): ValidationResult {
  const errors: string[] = [];
  if (!isRecord(raw)) return { ok: false, errors: ["Output was not a JSON object."], offTopic: false };

  for (const key of Object.keys(raw)) {
    if (!TOP_KEYS.has(key)) errors.push(`Unexpected field "${key}".`);
  }

  if (raw.onTopic === false) {
    return { ok: false, errors: ["off-topic"], offTopic: true };
  }
  if (raw.onTopic !== true) errors.push("onTopic must be true for a usable story.");
  const focus = raw.focus === "micro" || raw.focus === "macro" ? raw.focus : null;
  if (!focus) errors.push('focus must be "micro" or "macro".');

  const headline = asString(raw.headline);
  const summary = asString(raw.summary);
  if (!headline || headline.length < 8 || headline.length > 180) {
    errors.push("Headline must be 8 to 180 characters.");
  }
  if (!summary || summary.length < 80 || summary.length > 1400) {
    errors.push("Summary must be 80 to 1400 characters of plain English.");
  }

  const units: UnitId[] = [];
  if (!Array.isArray(raw.units) || raw.units.length < 1 || raw.units.length > 4) {
    errors.push("units must be 1 to 4 course unit ids.");
  } else {
    for (const unit of raw.units) {
      if (typeof unit !== "string" || !isUnitId(unit)) errors.push(`Unknown unit "${String(unit)}".`);
      else if (!units.includes(unit)) units.push(unit);
    }
    if (units.length === 0) errors.push("No valid course units.");
  }
  if (focus === "micro" && units.some((unit) => !isMicroUnit(unit))) {
    errors.push("A micro assignment can only use micro units.");
  }
  if (focus === "macro" && units.some((unit) => !isMacroUnit(unit))) {
    errors.push("A macro assignment can only use macro units.");
  }

  const articleFlat = squeeze(articleText);
  const facts = Array.isArray(raw.factsUsed) ? raw.factsUsed : null;
  if (!facts || facts.length < 2) errors.push("factsUsed needs at least two short quotes from the article.");
  else {
    for (const fact of facts) {
      const text = asString(fact);
      if (!text || text.length < 12) {
        errors.push("Each factsUsed entry must be a quote of at least 12 characters.");
        continue;
      }
      if (!articleFlat.includes(squeeze(text))) {
        errors.push(`Fact is not in the article: "${text.slice(0, 80)}".`);
      }
    }
  }

  const supported = supportedNumbers(articleText);
  const facing = [headline ?? "", summary ?? ""];

  const comprehension = Array.isArray(raw.comprehension) ? raw.comprehension : null;
  if (!comprehension || comprehension.length < 2 || comprehension.length > 3) {
    errors.push("comprehension needs 2 or 3 questions.");
  }
  const analysis = Array.isArray(raw.analysis) ? raw.analysis : null;
  if (!analysis || analysis.length < 3 || analysis.length > 5) {
    errors.push("analysis needs 3 to 5 questions.");
  }
  const multipleChoice = Array.isArray(raw.multipleChoice) ? raw.multipleChoice : null;
  if (!multipleChoice || multipleChoice.length < 3 || multipleChoice.length > 5) {
    errors.push("multipleChoice needs 3 to 5 questions.");
  }

  const questions: StoredQuestion[] = [];

  comprehension?.forEach((item, index) => {
    if (!isRecord(item)) {
      errors.push(`Comprehension ${index + 1} is not an object.`);
      return;
    }
    const prompt = asString(item.prompt);
    const modelAnswer = asString(item.modelAnswer);
    if (!prompt || prompt.length < 12) errors.push(`Comprehension ${index + 1} needs a prompt.`);
    if (!modelAnswer || modelAnswer.length < 12) errors.push(`Comprehension ${index + 1} needs a model answer.`);
    facing.push(prompt ?? "", modelAnswer ?? "");
    if (prompt && modelAnswer) {
      const question: ShortQuestion = {
        id: cleanId("comprehension", index),
        kind: "short",
        section: "comprehension",
        prompt,
        modelAnswer,
        rubric: ["Uses a fact from the article.", "Answers the question that was asked."],
        points: 2,
      };
      questions.push(question);
    }
  });

  analysis?.forEach((item, index) => {
    if (!isRecord(item)) {
      errors.push(`Analysis ${index + 1} is not an object.`);
      return;
    }
    const prompt = asString(item.prompt);
    const modelAnswer = asString(item.modelAnswer);
    const rubric = Array.isArray(item.rubric)
      ? item.rubric.map((entry) => asString(entry)).filter((entry): entry is string => !!entry && entry.length > 2)
      : [];
    if (!prompt || prompt.length < 12) errors.push(`Analysis ${index + 1} needs a prompt.`);
    if (!modelAnswer || modelAnswer.length < 12) errors.push(`Analysis ${index + 1} needs a model answer.`);
    if (rubric.length < 2) errors.push(`Analysis ${index + 1} needs at least two rubric criteria.`);
    facing.push(prompt ?? "", modelAnswer ?? "", ...rubric);
    if (prompt && modelAnswer && rubric.length >= 2) {
      const question: ShortQuestion = {
        id: cleanId("analysis", index),
        kind: "short",
        section: "analysis",
        prompt,
        modelAnswer,
        rubric,
        points: 3,
      };
      questions.push(question);
    }
  });

  let graphQuestion: GraphQuestion | null = null;
  if (raw.graph == null) {
    if (focus === "micro") errors.push("Every micro assignment needs a market, competition, or monopoly graph.");
  } else if (focus === "macro") {
    errors.push("Macro assignments do not include graphs. Ask policy questions instead.");
  } else {
    graphQuestion = buildGraph(raw.graph, errors, facing);
    if (graphQuestion) questions.push(graphQuestion);
  }

  multipleChoice?.forEach((item, index) => {
    if (!isRecord(item)) {
      errors.push(`Multiple choice ${index + 1} is not an object.`);
      return;
    }
    const prompt = asString(item.prompt);
    const explanation = asString(item.explanation);
    const choices = Array.isArray(item.choices) ? item.choices.map((choice) => asString(choice)) : [];
    const correctIndex = item.correctIndex;
    if (!prompt || prompt.length < 12) errors.push(`Multiple choice ${index + 1} needs a prompt.`);
    if (choices.length !== 4 || choices.some((choice) => !choice || choice.length < 1)) {
      errors.push(`Multiple choice ${index + 1} needs exactly 4 choices.`);
    }
    if (typeof correctIndex !== "number" || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
      errors.push(`Multiple choice ${index + 1} needs correctIndex 0, 1, 2, or 3.`);
    }
    if (!explanation || explanation.length < 12) errors.push(`Multiple choice ${index + 1} needs an explanation.`);
    const optionNotes = Array.isArray(item.choiceExplanations) ? item.choiceExplanations.map((note) => asString(note)) : null;
    const optionNotesOk =
      !!optionNotes && optionNotes.length === 4 && optionNotes.every((note) => !!note && note.length >= 4 && note.length <= 400);
    if (item.choiceExplanations != null && !optionNotesOk) {
      errors.push(`Multiple choice ${index + 1} needs choiceExplanations: exactly 4 short explanations, one per choice.`);
    }
    facing.push(
      prompt ?? "",
      explanation ?? "",
      ...choices.filter((choice): choice is string => !!choice),
      ...(optionNotesOk ? optionNotes!.filter((note): note is string => !!note) : []),
    );
    if (
      prompt &&
      explanation &&
      choices.length === 4 &&
      choices.every((choice): choice is string => !!choice) &&
      typeof correctIndex === "number" &&
      correctIndex >= 0 &&
      correctIndex <= 3
    ) {
      const question: McqQuestion = {
        id: cleanId("mcq", index),
        kind: "mcq",
        prompt,
        choices,
        correctIndex,
        explanation,
        ...(optionNotesOk ? { choiceExplanations: optionNotes!.map((note) => note as string) } : {}),
        points: 1,
      };
      questions.push(question);
    }
  });

  for (const text of facing) {
    const invented = unsupportedNumbers(text, supported);
    if (invented.length > 0) {
      errors.push(`Number not in the article: ${invented.slice(0, 4).join(", ")}.`);
      break;
    }
  }

  if (focus === "macro") {
    const askedToDraw = facing.join(" ").match(/\b(draw|sketch) (a |the )?(graph|diagram|curve)|\bshift the (AD|SRAS|LRAS|money supply|Phillips)\b/i);
    if (askedToDraw) errors.push("Macro questions must not ask students to draw or shift a graph.");
  }

  if (errors.length > 0 || !headline || !summary || !focus) {
    return { ok: false, errors: errors.length ? errors : ["Incomplete assignment."], offTopic: false };
  }

  return {
    ok: true,
    value: { headline, summary, units, focus, questions },
  };
}

function buildGraph(raw: unknown, errors: string[], facing: string[]): GraphQuestion | null {
  if (!isRecord(raw)) {
    errors.push("graph must be an object.");
    return null;
  }
  const prompt = asString(raw.prompt);
  const explanation = asString(raw.explanation);
  const graphType = asString(raw.graphType);
  if (!prompt || prompt.length < 12) errors.push("Graph prompt is missing.");
  if (!explanation || explanation.length < 12) errors.push("Graph explanation is missing.");
  if (!graphType || !STUDENT_GRAPH_TYPES.has(graphType)) {
    errors.push("Students draw a supply-and-demand diagram, a competitive firm, or a monopoly. Do not assign a production possibilities frontier, AD/AS, a money market, loanable funds, or a Phillips curve.");
  }
  if (!prompt || !explanation || !graphType || !isGraphType(graphType) || !STUDENT_GRAPH_TYPES.has(graphType)) return null;

  const allowed = new Set<CurveId>(curvesFor(graphType));
  const shifts: GraphSpec["expect"]["shifts"] = {};
  if (raw.shifts != null) {
    if (!Array.isArray(raw.shifts)) errors.push("graph.shifts must be an array.");
    else {
      for (const shift of raw.shifts) {
        if (!isRecord(shift)) {
          errors.push("Each shift needs a curve and a direction.");
          continue;
        }
        const curve = asString(shift.curve);
        const direction = asString(shift.direction);
        if (!curve || !isCurveId(curve) || !allowed.has(curve)) {
          errors.push(`Curve "${String(shift.curve)}" is not on a ${graphType} diagram.`);
          continue;
        }
        if (direction !== "left" && direction !== "right") {
          errors.push(`Shift direction for ${curve} must be left or right.`);
          continue;
        }
        shifts[curve] = direction;
      }
    }
  }

  const spec: GraphSpec = {
    type: graphType as GraphType,
    expect: { shifts },
    axis: readAxis(raw.axis, graphType),
    explanation,
    labels: readLabels(raw.labels, allowed, errors),
  };

  const floor = readControl(raw.floor, "floor", errors);
  const ceiling = readControl(raw.ceiling, "ceiling", errors);
  const quota = readControl(raw.quota, "quota", errors);
  if (floor) spec.expect.floor = floor;
  if (ceiling) spec.expect.ceiling = ceiling;
  if (quota) spec.expect.quota = quota;
  if (raw.tax === "present") spec.expect.tax = "present";
  else if (raw.tax != null) errors.push('graph.tax must be "present" or null.');
  if (raw.markEquilibrium === true) spec.expect.markEquilibrium = true;
  if (raw.ppcPoint === "inside" || raw.ppcPoint === "on" || raw.ppcPoint === "outside") {
    spec.expect.ppcPoint = raw.ppcPoint;
  } else if (raw.ppcPoint != null) errors.push("ppcPoint must be inside, on, or outside.");

  if ((floor || ceiling || quota || spec.expect.tax) && graphType !== "market") {
    errors.push("Price floors, ceilings, quotas, and tax or tariff wedges belong on a market diagram.");
  }
  if (spec.expect.ppcPoint && graphType !== "ppc") errors.push("ppcPoint is only for a PPC diagram.");

  const hasAction =
    Object.keys(shifts).length > 0 ||
    !!floor ||
    !!ceiling ||
    !!quota ||
    !!spec.expect.tax ||
    !!spec.expect.markEquilibrium ||
    !!spec.expect.ppcPoint;
  if (!hasAction) errors.push("The graph needs a shift, a control, or a point to mark.");

  facing.push(prompt, explanation);
  return { id: "graph-1", kind: "graph", prompt, points: 4, spec };
}

function readControl(value: unknown, name: string, errors: string[]): "binding" | "nonbinding" | undefined {
  if (value == null) return undefined;
  if (value === "binding" || value === "nonbinding") return value;
  errors.push(`${name} must be "binding", "nonbinding", or null.`);
  return undefined;
}

function readAxis(value: unknown, type: GraphType): { x: string; y: string } {
  const fallback = defaultAxis(type);
  if (!isRecord(value)) return fallback;
  const x = asString(value.x);
  const y = asString(value.y);
  return {
    x: x && x.length <= 48 ? x : fallback.x,
    y: y && y.length <= 48 ? y : fallback.y,
  };
}

function readLabels(
  value: unknown,
  allowed: Set<CurveId>,
  errors: string[],
): GraphSpec["labels"] | undefined {
  if (value == null) return undefined;
  if (!isRecord(value)) {
    errors.push("graph.labels must be an object.");
    return undefined;
  }
  const labels: Partial<Record<CurveId, string>> = {};
  for (const [key, label] of Object.entries(value)) {
    if (!isCurveId(key) || !allowed.has(key)) {
      errors.push(`Label for unknown curve "${key}".`);
      continue;
    }
    const text = asString(label);
    if (!text || text.length > 28) {
      errors.push(`Label for ${key} must be a short string.`);
      continue;
    }
    labels[key] = text;
  }
  return labels;
}

export const ALLOWED_CURVES = CURVES;
