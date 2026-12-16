export const GRAPH_TYPES = ["market", "competition", "monopoly", "adas", "money", "loanable", "ppc", "phillips"] as const;
export type GraphType = (typeof GRAPH_TYPES)[number];

export const CURVES = [
  "demand",
  "supply",
  "ad",
  "sras",
  "lras",
  "md",
  "ms",
  "lfDemand",
  "lfSupply",
  "ppc",
  "srpc",
  "lrpc",
  "mc",
  "atc",
  "mr",
  "priceLine",
] as const;
export type CurveId = (typeof CURVES)[number];

export const SHIFT_MIN = -28;
export const SHIFT_MAX = 28;
export const SHIFT_THRESHOLD = 8;
export const POINT_TOLERANCE = 10;
export const SNAP_TOLERANCE = 12;
export const CONTROL_GAP = 4;

export type GraphExpect = {
  shifts?: Partial<Record<CurveId, "left" | "right">>;
  floor?: "binding" | "nonbinding";
  ceiling?: "binding" | "nonbinding";
  quota?: "binding" | "nonbinding";
  tax?: "present";
  markEquilibrium?: boolean;
  ppcPoint?: "inside" | "on" | "outside";
};

export type GraphSpec = {
  type: GraphType;
  expect: GraphExpect;
  axis: { x: string; y: string };
  explanation: string;
  labels?: Partial<Record<CurveId, string>>;
};

export type GraphAnswer = {
  shifts: Partial<Record<CurveId, number>>;
  floor: number | null;
  ceiling: number | null;
  quota: number | null;
  tax: number | null;
  e1: { x: number; y: number } | null;
  e2: { x: number; y: number } | null;
  point: { x: number; y: number } | null;
};

export type ToolName = "floor" | "ceiling" | "quota" | "tax" | "point";

export type PublicGraph = {
  type: GraphType;
  axis: { x: string; y: string };
  labels?: Partial<Record<CurveId, string>>;
  draggable: CurveId[];
  guides: CurveId[];
  tools: ToolName[];
  marks: Array<"e1" | "e2">;
};

export const VIEW = { w: 420, h: 340, left: 58, right: 386, top: 22, bottom: 286 };

const CURVES_FOR: Record<GraphType, CurveId[]> = {
  market: ["demand", "supply"],
  competition: ["mc"],
  monopoly: ["demand", "mc"],
  adas: ["ad", "sras", "lras"],
  money: ["md", "ms"],
  loanable: ["lfDemand", "lfSupply"],
  ppc: ["ppc"],
  phillips: ["srpc", "lrpc"],
};

const GUIDES_FOR: Record<GraphType, CurveId[]> = {
  market: [],
  competition: ["priceLine", "atc"],
  monopoly: ["mr", "atc"],
  adas: [],
  money: [],
  loanable: [],
  ppc: [],
  phillips: [],
};

export function curvesFor(type: GraphType): CurveId[] {
  return CURVES_FOR[type];
}

export function guidesFor(type: GraphType): CurveId[] {
  return GUIDES_FOR[type];
}

export function isGraphType(value: string): value is GraphType {
  return (GRAPH_TYPES as readonly string[]).includes(value);
}

export function isCurveId(value: string): value is CurveId {
  return (CURVES as readonly string[]).includes(value);
}

export function defaultAxis(type: GraphType): { x: string; y: string } {
  switch (type) {
    case "market":
    case "competition":
    case "monopoly":
      return { x: "Quantity", y: "Price" };
    case "adas":
      return { x: "Real GDP", y: "Price level" };
    case "money":
      return { x: "Quantity of money", y: "Nominal interest rate" };
    case "loanable":
      return { x: "Quantity of funds", y: "Real interest rate" };
    case "ppc":
      return { x: "Good X", y: "Good Y" };
    case "phillips":
      return { x: "Unemployment", y: "Inflation" };
  }
}

export function defaultLabel(curve: CurveId): string {
  const labels: Record<CurveId, string> = {
    demand: "D",
    supply: "S",
    ad: "AD",
    sras: "SRAS",
    lras: "LRAS",
    md: "Md",
    ms: "Ms",
    lfDemand: "D",
    lfSupply: "S",
    ppc: "PPC",
    srpc: "SRPC",
    lrpc: "LRPC",
    mc: "MC",
    atc: "ATC",
    mr: "MR",
    priceLine: "P = MR",
  };
  return labels[curve];
}

export function curveLabel(spec: { labels?: GraphSpec["labels"] }, curve: CurveId): string {
  return spec.labels?.[curve] || defaultLabel(curve);
}

export function emptyAnswer(): GraphAnswer {
  return { shifts: {}, floor: null, ceiling: null, quota: null, tax: null, e1: null, e2: null, point: null };
}

export function clampShift(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(SHIFT_MIN, Math.min(SHIFT_MAX, value));
}

export function classifyShift(value: number): "left" | "right" | "none" {
  if (value >= SHIFT_THRESHOLD) return "right";
  if (value <= -SHIFT_THRESHOLD) return "left";
  return "none";
}

type Family = "down" | "up" | "vertical" | "ppc";

export function curveFamily(curve: CurveId): Family {
  switch (curve) {
    case "demand":
    case "ad":
    case "md":
    case "lfDemand":
    case "srpc":
    case "mr":
      return "down";
    case "mc":
      return "up";
    case "supply":
    case "sras":
    case "lfSupply":
      return "up";
    case "lras":
    case "ms":
    case "lrpc":
      return "vertical";
    case "ppc":
      return "ppc";
    case "atc":
    case "priceLine":
      return "vertical";
  }
}

export function ppcMax(shift: number): number {
  return 70 * (1 + shift / 80);
}

export function toSvg(point: { x: number; y: number }): { x: number; y: number } {
  const width = VIEW.right - VIEW.left;
  const height = VIEW.bottom - VIEW.top;
  return {
    x: VIEW.left + (point.x / 100) * width,
    y: VIEW.bottom - (point.y / 100) * height,
  };
}

export function fromSvg(x: number, y: number): { x: number; y: number } {
  const width = VIEW.right - VIEW.left;
  const height = VIEW.bottom - VIEW.top;
  return {
    x: ((x - VIEW.left) / width) * 100,
    y: ((VIEW.bottom - y) / height) * 100,
  };
}

export function samplesForCurve(curve: CurveId, shift: number, tax = 0): Array<{ x: number; y: number }> {
  if (curve === "priceLine") return [{ x: 4, y: 55 }, { x: 96, y: 55 }];
  if (curve === "atc") {
    const points: Array<{ x: number; y: number }> = [];
    for (let quantity = 8; quantity <= 92; quantity += 4) points.push({ x: quantity, y: 26 + (quantity - 48) ** 2 / 55 });
    return points;
  }
  if (curve === "mr") {
    const points: Array<{ x: number; y: number }> = [];
    for (let quantity = 0; quantity <= 72; quantity += 4) {
      const y = 90 + shift - 2 * quantity;
      if (y >= -2 && y <= 104) points.push({ x: quantity, y });
    }
    return points;
  }
  if (curve === "mc") {
    const points: Array<{ x: number; y: number }> = [];
    for (let quantity = 0; quantity <= 100; quantity += 4) {
      const y = 15 - shift + quantity;
      if (y >= -2 && y <= 104) points.push({ x: quantity, y });
    }
    return points;
  }
  const family = curveFamily(curve);
  if (family === "vertical") {
    const x = 40 + shift;
    return [
      { x, y: 2 },
      { x, y: 98 },
    ];
  }
  if (family === "ppc") {
    const max = ppcMax(shift);
    const points: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= 28; i += 1) {
      const theta = (i / 28) * (Math.PI / 2);
      points.push({ x: max * Math.cos(theta), y: max * Math.sin(theta) });
    }
    return points;
  }
  const points: Array<{ x: number; y: number }> = [];
  const verticalTax = curve === "supply" || curve === "lfSupply" ? tax : 0;
  for (let quantity = 0; quantity <= 100; quantity += 4) {
    const y =
      family === "down" ? 90 + shift - quantity : 10 - shift + quantity + verticalTax;
    if (y >= -2 && y <= 104) points.push({ x: quantity, y });
  }
  return points;
}

export function pathFromSamples(samples: Array<{ x: number; y: number }>): string {
  return samples
    .map((point, index) => {
      const svg = toSvg(point);
      return `${index === 0 ? "M" : "L"}${svg.x.toFixed(1)} ${svg.y.toFixed(1)}`;
    })
    .join(" ");
}

type Pair = { hD: number; hS: number };

function pairFor(type: GraphType, shifts: GraphAnswer["shifts"]): Pair | null {
  if (type === "market") return { hD: shifts.demand ?? 0, hS: shifts.supply ?? 0 };
  if (type === "loanable") return { hD: shifts.lfDemand ?? 0, hS: shifts.lfSupply ?? 0 };
  if (type === "adas") return { hD: shifts.ad ?? 0, hS: shifts.sras ?? 0 };
  return null;
}

export function unconstrainedEquilibrium(
  type: GraphType,
  shifts: GraphAnswer["shifts"],
): { x: number; y: number } | null {
  const pair = pairFor(type, shifts);
  if (pair) {
    return {
      x: 40 + (pair.hD + pair.hS) / 2,
      y: 50 + (pair.hD - pair.hS) / 2,
    };
  }
  if (type === "money") {
    const x = 40 + (shifts.ms ?? 0);
    return { x, y: 90 + (shifts.md ?? 0) - x };
  }
  if (type === "phillips") {
    const x = 40 + (shifts.lrpc ?? 0);
    return { x, y: 90 + (shifts.srpc ?? 0) - x };
  }
  return null;
}

export type MarketNote = "equilibrium" | "surplus" | "shortage" | "quota" | "tax";

/**
 * Outcome in a supply-and-demand style diagram after the student's shifts
 * and controls. A binding floor trades the quantity demanded. A binding
 * ceiling trades the quantity supplied.
 */
export function marketOutcome(
  hD: number,
  hS: number,
  controls: Pick<GraphAnswer, "floor" | "ceiling" | "quota" | "tax">,
): { x: number; y: number; note: MarketNote; sellerY?: number } {
  const tax = controls.tax ?? 0;
  const baseX = 40 + (hD + hS) / 2;
  const baseY = 50 + (hD - hS) / 2;
  if (controls.floor != null && controls.floor > baseY + CONTROL_GAP) {
    return { x: 90 + hD - controls.floor, y: controls.floor, note: "surplus" };
  }
  if (controls.ceiling != null && controls.ceiling < baseY - CONTROL_GAP) {
    return { x: controls.ceiling - 10 + hS - tax, y: controls.ceiling, note: "shortage" };
  }
  if (controls.quota != null && controls.quota < baseX - CONTROL_GAP) {
    return { x: controls.quota, y: 90 + hD - controls.quota, note: "quota" };
  }
  const x = baseX - tax / 2;
  const y = 90 + hD - x;
  if (tax > 0) return { x, y, note: "tax", sellerY: y - tax };
  return { x, y, note: "equilibrium" };
}

function clampChart(value: number): number {
  return Math.max(8, Math.min(92, value));
}

export function quantityDemand(price: number, demandShift = 0): number {
  return 90 + demandShift - price;
}

export function quantitySupply(price: number, supplyShift = 0, tax = 0): number {
  return price - 10 + supplyShift - tax;
}

export function competitionPoint(mcShift: number): { x: number; y: number } {
  return { x: 40 + mcShift, y: 55 };
}

export function monopolyPoint(demandShift: number, mcShift: number): { x: number; y: number } {
  const quantity = (80 + demandShift + mcShift) / 3;
  return { x: quantity, y: 90 + demandShift - quantity };
}

export function originalEquilibrium(type: GraphType): { x: number; y: number } | null {
  if (type === "competition") return competitionPoint(0);
  if (type === "monopoly") return monopolyPoint(0, 0);
  return unconstrainedEquilibrium(type, {});
}

export function intersectionPoint(type: GraphType, answer: GraphAnswer): { x: number; y: number } | null {
  if (type === "competition") return competitionPoint(answer.shifts.mc ?? 0);
  if (type === "monopoly") return monopolyPoint(answer.shifts.demand ?? 0, answer.shifts.mc ?? 0);
  if (type === "market" || type === "loanable") {
    const demandShift = type === "market" ? answer.shifts.demand ?? 0 : answer.shifts.lfDemand ?? 0;
    const supplyShift = type === "market" ? answer.shifts.supply ?? 0 : answer.shifts.lfSupply ?? 0;
    return marketOutcome(demandShift, supplyShift, { floor: null, ceiling: null, quota: null, tax: answer.tax });
  }
  return unconstrainedEquilibrium(type, answer.shifts);
}

export function needsE2(spec: GraphSpec): boolean {
  const shifts = spec.expect.shifts ?? {};
  return Object.values(shifts).some((direction) => direction === "left" || direction === "right") || spec.expect.tax === "present";
}

export function snapPoint(type: GraphType, answer: GraphAnswer, raw: { x: number; y: number }): { x: number; y: number } {
  const targets = [originalEquilibrium(type), intersectionPoint(type, answer)].filter(
    (point): point is { x: number; y: number } => point != null,
  );
  let best = { x: Math.max(0, Math.min(100, raw.x)), y: Math.max(0, Math.min(100, raw.y)) };
  let bestDistance = SNAP_TOLERANCE;
  for (const target of targets) {
    const distance = Math.hypot(raw.x - target.x, raw.y - target.y);
    if (distance <= bestDistance) {
      best = target;
      bestDistance = distance;
    }
  }
  return best;
}

/** A clear correct diagram for review. Grading does not use these magnitudes. */
export function solutionAnswer(spec: GraphSpec): GraphAnswer {
  const shifts: GraphAnswer["shifts"] = {};
  for (const curve of curvesFor(spec.type)) {
    const direction = spec.expect.shifts?.[curve];
    if (direction === "left") shifts[curve] = -16;
    if (direction === "right") shifts[curve] = 16;
  }
  const base = unconstrainedEquilibrium(spec.type, shifts) ?? { x: 40, y: 50 };
  const answer: GraphAnswer = {
    shifts,
    floor: spec.expect.floor ? clampChart(spec.expect.floor === "binding" ? base.y + 14 : base.y - 14) : null,
    ceiling: spec.expect.ceiling ? clampChart(spec.expect.ceiling === "binding" ? base.y - 14 : base.y + 14) : null,
    quota: spec.expect.quota ? clampChart(spec.expect.quota === "binding" ? base.x - 14 : base.x + 14) : null,
    tax: spec.expect.tax === "present" ? 12 : null,
    e1: null,
    e2: null,
    point: null,
  };
  if (spec.expect.ppcPoint) {
    const max = ppcMax(shifts.ppc ?? 0);
    if (spec.expect.ppcPoint === "on") answer.point = { x: max / Math.SQRT2, y: max / Math.SQRT2 };
    else if (spec.expect.ppcPoint === "inside") answer.point = { x: max * 0.28, y: max * 0.28 };
    else answer.point = { x: Math.min(96, max * 0.86), y: Math.min(96, max * 0.86) };
    answer.e1 = answer.point;
  } else if (spec.expect.markEquilibrium) {
    answer.e1 = originalEquilibrium(spec.type);
    if (needsE2(spec)) answer.e2 = intersectionPoint(spec.type, answer);
    answer.point = answer.e2 ?? answer.e1;
  }
  return answer;
}

export function outcomePoint(type: GraphType, answer: GraphAnswer): { x: number; y: number } | null {
  if (type === "competition" || type === "monopoly") return intersectionPoint(type, answer);
  if (type === "market") {
    return marketOutcome(answer.shifts.demand ?? 0, answer.shifts.supply ?? 0, answer);
  }
  if (type === "loanable") {
    return marketOutcome(answer.shifts.lfDemand ?? 0, answer.shifts.lfSupply ?? 0, answer);
  }
  return unconstrainedEquilibrium(type, answer.shifts);
}

export function classifyPpc(
  point: { x: number; y: number },
  shift: number,
): "inside" | "on" | "outside" | "invalid" {
  if (point.x < 0 || point.y < 0) return "invalid";
  const max = ppcMax(shift);
  if (max <= 0) return "invalid";
  const radius = (point.x / max) ** 2 + (point.y / max) ** 2;
  if (radius < 0.72) return "inside";
  if (radius > 1.32) return "outside";
  return "on";
}

export function toolsFor(spec: GraphSpec): ToolName[] {
  const tools: ToolName[] = [];
  if (spec.expect.floor) tools.push("floor");
  if (spec.expect.ceiling) tools.push("ceiling");
  if (spec.expect.quota) tools.push("quota");
  if (spec.expect.tax) tools.push("tax");
  if (spec.expect.markEquilibrium || spec.expect.ppcPoint) tools.push("point");
  return tools;
}

export function marksFor(spec: GraphSpec): Array<"e1" | "e2"> {
  if (!spec.expect.markEquilibrium) return [];
  return needsE2(spec) ? ["e1", "e2"] : ["e1"];
}

export function toPublicGraph(spec: GraphSpec): PublicGraph {
  return {
    type: spec.type,
    axis: spec.axis,
    labels: spec.labels,
    draggable: curvesFor(spec.type),
    guides: guidesFor(spec.type),
    tools: toolsFor(spec),
    marks: marksFor(spec),
  };
}

export function curveStroke(curve: CurveId): string {
  if (curve === "mc") return "var(--supply)";
  if (curve === "atc" || curve === "priceLine") return "var(--vertical)";
  if (curve === "mr") return "var(--floor)";
  const family = curveFamily(curve);
  if (family === "up") return "var(--supply)";
  if (family === "vertical") return "var(--vertical)";
  if (family === "ppc") return "var(--ppc)";
  return "var(--demand)";
}
