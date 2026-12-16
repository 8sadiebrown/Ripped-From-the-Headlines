export const UNITS = [
  { id: "supply-demand", label: "Supply and demand" },
  { id: "ceilings-floors-quotas", label: "Ceilings, floors, and quotas" },
  { id: "elasticity", label: "Elasticity" },
  { id: "perfect-competition", label: "Perfect competition" },
  { id: "monopoly", label: "Monopoly" },
  { id: "monopolistic-competition", label: "Monopolistic competition" },
  { id: "monopoly-power", label: "Measures of monopoly power" },
  { id: "recessions", label: "Recessions, GDP, and prices" },
  { id: "monetary-policy", label: "The Federal Reserve" },
  { id: "fiscal-policy", label: "Fiscal policy" },
] as const;

export const MICRO_UNITS = [
  "supply-demand",
  "ceilings-floors-quotas",
  "elasticity",
  "perfect-competition",
  "monopoly",
  "monopolistic-competition",
  "monopoly-power",
] as const;

export const MACRO_UNITS = ["recessions", "monetary-policy", "fiscal-policy"] as const;

const MICRO_SET = new Set<string>(MICRO_UNITS);
const MACRO_SET = new Set<string>(MACRO_UNITS);

export type UnitId = (typeof UNITS)[number]["id"];

const UNIT_SET = new Set<string>(UNITS.map((unit) => unit.id));

const LEGACY_LABELS: Record<string, string> = {
  "price-controls": "Ceilings, floors, and quotas",
  "taxes-subsidies": "Supply and demand",
  surplus: "Supply and demand",
  trade: "Supply and demand",
  "market-structures": "Monopoly",
  externalities: "Supply and demand",
  scarcity: "Supply and demand",
  gdp: "Recessions, GDP, and prices",
  inflation: "Recessions, GDP, and prices",
  unemployment: "Recessions, GDP, and prices",
  adas: "Recessions, GDP, and prices",
  fiscal: "Fiscal policy",
  monetary: "The Federal Reserve",
  "money-banking": "The Federal Reserve",
  phillips: "The Federal Reserve",
  "exchange-rates": "Recessions, GDP, and prices",
  "loanable-funds": "Fiscal policy",
};

export function isUnitId(value: string): value is UnitId {
  return UNIT_SET.has(value);
}

export function unitLabel(id: string): string {
  return UNITS.find((unit) => unit.id === id)?.label ?? LEGACY_LABELS[id] ?? id;
}

export type CourseFocus = "micro" | "macro";

export function isMicroUnit(id: string): boolean {
  return MICRO_SET.has(id);
}

export function isMacroUnit(id: string): boolean {
  return MACRO_SET.has(id);
}

export function assignmentFocus(units: string[]): CourseFocus {
  const micro = units.filter(isMicroUnit).length;
  const macro = units.filter(isMacroUnit).length;
  if (macro > micro) return "macro";
  return "micro";
}

/** About 7 of every 10 editions are micro. The count is how many editions already exist. */
export function preferMicro(existingCount: number): boolean {
  return existingCount % 10 < 7;
}
