import type { GraphSpec } from "./graph/model";
import type { StoredQuestion } from "./questions";
import type { UnitId } from "./units";

export type BankItem = { unit: UnitId; question: StoredQuestion };

function mcq(unit: UnitId, id: string, prompt: string, choices: [string, string, string, string], correctIndex: number, explanation: string): BankItem {
  return {
    unit,
    question: { id, kind: "mcq", prompt, choices, correctIndex, explanation, points: 1 },
  };
}

function diagram(unit: UnitId, id: string, prompt: string, spec: GraphSpec): BankItem {
  return { unit, question: { id, kind: "graph", prompt, points: 1, spec } };
}

const marketAxis = { x: "Quantity", y: "Price" };

export const PRACTICE_BANK: BankItem[] = [
  mcq("supply-demand", "sd1", "A change in the price of the good changes", ["quantity demand, a movement along the demand curve", "demand, a shift of the whole curve", "the lever that moves supply", "quantity supply only"], 0, "Demand is the whole curve: willing and able at all prices. Quantity demand is one point on it. The good's own price moves you along the curve."),
  mcq("supply-demand", "sd2", "Which of these is a lever that shifts demand?", ["income, tastes, expectations, population, or the price of a complement or substitute", "the current price of this good", "a movement from E1 to a point on the same curve", "quantity supply"], 0, "Those are exogenous levers. A change in this good's own price changes quantity demand, not demand."),
  mcq("supply-demand", "sd3", "Equilibrium is the price where", ["quantity demand equals quantity supply", "the ceiling is binding", "elasticity equals zero", "marginal cost is above price"], 0, "At equilibrium, the amount buyers want equals the amount sellers want. Price and quantity are read off the axes from that point."),
  diagram("supply-demand", "sdg", "A new use makes buyers willing to pay more at every price. Shift demand right, leave supply put, mark E1 at the original intersection, then mark E2 at the new intersection.", { type: "market", axis: marketAxis, expect: { shifts: { demand: "right" }, markEquilibrium: true }, explanation: "The lever is tastes or a new use. Demand shifts right. E1 is the old intersection. E2 is the new one: a higher price and a higher quantity." }),
  diagram("supply-demand", "sdtax", "Leave both curves put. Add a per-unit tax wedge, mark E1 at the original intersection, and mark E2 at the price buyers pay after the wedge.", { type: "market", axis: marketAxis, expect: { tax: "present", markEquilibrium: true }, explanation: "The wedge opens a gap between the price buyers pay and the price sellers receive. Quantity falls. The triangle between the old intersection and the wedge is deadweight loss." }),

  mcq("ceilings-floors-quotas", "cf1", "A price ceiling is", ["a legal maximum price, binding when it is below equilibrium", "a legal minimum price", "a legal maximum quantity", "a shift of demand"], 0, "A ceiling protects buyers. It binds only when the legal maximum is below the equilibrium price. Then quantity demand exceeds quantity supply: a shortage."),
  mcq("ceilings-floors-quotas", "cf2", "A binding price floor causes", ["a surplus: quantity supply exceeds quantity demand", "a shortage", "demand to shift left", "quantity demand to equal quantity supply"], 0, "A floor is a legal minimum. It binds when it is above equilibrium. Sellers want to sell more than buyers want to buy."),
  mcq("ceilings-floors-quotas", "cf3", "A supply quota is", ["a legal maximum quantity a producer may provide", "a legal minimum price", "a tax wedge", "a right shift of supply"], 0, "The quota caps quantity. The price is then read off demand at that quantity."),
  diagram("ceilings-floors-quotas", "cfg", "Leave both curves put. Place a binding price ceiling below equilibrium and mark E1 at the original intersection. The gap between quantity demand and quantity supply is the shortage.", { type: "market", axis: marketAxis, expect: { ceiling: "binding", markEquilibrium: true }, explanation: "A binding ceiling sits below E1. At that price, quantity demand is greater than quantity supply. The horizontal gap is the shortage." }),

  mcq("elasticity", "el1", "Price elasticity of demand is", ["the percent change in quantity divided by the percent change in price, usually in absolute value", "the slope of supply", "always greater than 1", "the same thing as a shift of demand"], 0, "E = %ΔQ / %ΔP. The course almost always uses the absolute value. Less than 1 is inelastic, equal to 1 is unit elastic, and greater than 1 is elastic."),
  mcq("elasticity", "el2", "If Qy = 20 − 2·Py, the elasticity at a price of $8 is", ["4 in absolute value", "2", "0.5", "20"], 0, "At $8, quantity is 4. The formula is (P0/Q0)·(ΔQ/ΔP) = (8/4)·(−2) = −4. The absolute value is 4, so demand is elastic there."),
  mcq("elasticity", "el3", "A negative cross-price elasticity means the other good is", ["a complement", "a substitute", "inferior", "perfectly elastic"], 0, "The sign matters for cross-price and income elasticities. Negative cross-price means complements. Positive means substitutes. Weak if the absolute value is under 1."),

  mcq("perfect-competition", "pc1", "A firm in perfect competition", ["faces a horizontal demand curve at the market price and is a price taker", "sets price where demand is tangent to ATC", "has MR below demand", "earns positive economic profit in the long run"], 0, "Many firms, an identical product, and no barriers. The firm sells all it wants at the market price, so P = MR is a horizontal line."),
  mcq("perfect-competition", "pc2", "The firm produces the quantity where", ["marginal revenue equals marginal cost", "price equals average fixed cost", "demand crosses ATC from above only", "quantity demand equals the quota"], 0, "Profit is total revenue minus total cost. The quantity that maximizes profit is where MR = MC. Read profit by comparing price with ATC."),
  mcq("perfect-competition", "pc3", "The firm should shut down in the short run when", ["price is below average variable cost", "price is below average total cost but above average variable cost", "economic profit is zero", "fixed cost is positive"], 0, "If price covers AVC, the firm loses less by producing than by shutting down. If price is below AVC, it shuts down. At P = AVC it can go either way."),
  diagram("perfect-competition", "pcg", "A rise in a variable cost, such as feed, shifts the firm's marginal cost left. Leave the market price put, mark E1 where MC used to cross P = MR, then mark E2 where the new MC crosses P = MR.", { type: "competition", axis: marketAxis, labels: { mc: "MC" }, expect: { shifts: { mc: "left" }, markEquilibrium: true }, explanation: "The competitive firm takes price as given, so P = MR stays horizontal. Higher marginal cost shifts MC left. The new Q* is smaller. If price is still above ATC there is still a profit; if price falls below ATC the firm has a loss." }),

  mcq("monopoly", "mo1", "A monopolist maximizes profit where", ["marginal revenue equals marginal cost, then reads the price off demand", "price equals marginal cost", "MR is horizontal", "ATC is minimized"], 0, "One firm with a barrier to entry sets quantity where MR = MC. Price comes from the demand curve at that quantity, so price is above MR."),
  mcq("monopoly", "mo2", "A natural monopoly has", ["average total cost still falling over the relevant range of demand", "many identical firms", "a horizontal demand curve", "zero barriers"], 0, "Economies of scale make one firm cheaper than several. MC can sit below ATC. Regulators sometimes use ATC pricing instead of MC pricing."),
  mcq("monopoly", "mo3", "Profit on the monopoly diagram is", ["(price minus ATC) times Q*", "the whole area under demand", "MR minus demand", "zero whenever MR = MC"], 0, "Q* is where MR = MC. The rectangle between price and ATC, out to Q*, is economic profit."),
  diagram("monopoly", "mog", "Buyers leave the market, so demand shifts left. Leave marginal cost put. Mark E1 at the original price and quantity, then E2 at the new price and quantity.", { type: "monopoly", axis: marketAxis, labels: { demand: "D", mc: "MC" }, expect: { shifts: { demand: "left" }, markEquilibrium: true }, explanation: "A left shift of demand pulls MR left with it. The new Q* is where the new MR crosses MC, and the new price is read off the new demand curve. Both price and quantity fall." }),

  mcq("monopolistic-competition", "mx1", "Monopolistic competition has", ["many firms, differentiated products, and limited price setting", "one firm and a unique product", "identical products and no brand", "a legal quota on every firm"], 0, "Firms have some brand barrier, so the firm diagram looks like a monopoly at first. Entry is still possible."),
  mcq("monopolistic-competition", "mx2", "Entry in monopolistic competition continues until", ["economic profit is zero and demand is tangent to long-run average total cost", "price equals marginal cost", "the Herfindahl index is zero", "the firm shuts down"], 0, "Entry makes the firm's demand more elastic and shifts it left until it is tangent to LRATC. Economic profit is then zero."),
  mcq("monopolistic-competition", "mx3", "Compared with perfect competition, monopolistic competition in the long run has", ["a price above marginal cost and excess capacity", "zero barriers and a horizontal firm demand", "one firm", "a binding ceiling"], 0, "The tangency is on the falling part of ATC, so the firm produces less than the efficient scale."),

  mcq("monopoly-power", "mp1", "The Lerner index measures", ["how far price sits above marginal cost, as a share of price", "the unemployment rate", "income elasticity", "the CPI"], 0, "A larger gap between price and marginal cost means more monopoly power."),
  mcq("monopoly-power", "mp2", "Third-degree price discrimination means", ["different prices for different groups of buyers", "a different price for every unit sold to one buyer", "a quantity discount only", "a price ceiling"], 0, "First degree charges each buyer's willingness to pay. Second degree uses the quantity bought, such as a block price. Third degree splits buyers into groups."),
  mcq("monopoly-power", "mp3", "The Herfindahl-Hirschman index is", ["the sum of squared market shares, used to judge a merger", "the number of firms", "price elasticity", "a price floor"], 0, "Squaring shares gives extra weight to large firms. A merger that raises the index a lot draws more scrutiny."),

  mcq("recessions", "re1", "The NBER calls a recession", ["a significant decline in activity, spread across the economy, lasting more than a few months, from peak to trough", "any month in which the CPI falls", "a rise in the federal funds rate", "a point inside a production frontier"], 0, "An expansion is the normal state. A recession is a shock, not something that happens just because time passed."),
  mcq("recessions", "re2", "The unemployment rate is", ["the number unemployed divided by the labor force", "unemployed divided by the whole population", "one minus the CPI", "the capacity utilization rate"], 0, "The labor force is people 16 and older, not institutionalized, who are working at least an hour for pay or actively looking. Inflation is the percent change in the CPI."),
  mcq("recessions", "re3", "Real income is", ["nominal income divided by the CPI, times 100", "nominal income times the CPI", "the unemployment rate", "government spending minus taxes"], 0, "Dividing by the CPI strips out the change in prices. A dollar from an earlier year can be restated in a later year's prices the same way."),

  mcq("monetary-policy", "fe1", "The Fed's mandate is", ["maximum employment, stable prices, and moderate long-term interest rates", "a balanced federal budget", "a zero unemployment rate every month", "setting the minimum wage"], 0, "The 1977 Federal Reserve Act states that mandate. The Fed was created in 1913."),
  mcq("monetary-policy", "fe2", "An open-market purchase of securities", ["adds reserves and tends to lower the federal funds rate", "is a tax cut", "raises the CPI one for one", "is fiscal policy"], 0, "The FOMC's main tool is open-market operations. Buying securities puts reserves into the banking system."),
  mcq("monetary-policy", "fe3", "The quantity theory of money says that, other things equal, faster money growth", ["raises the price level", "lowers the price level", "is a change in tax rates", "shifts a firm's ATC"], 0, "More money chasing the same goods shows up as higher prices. The Fed watches that when it sets policy."),

  mcq("fiscal-policy", "fp1", "Fiscal policy is", ["government spending and taxes", "open-market operations", "the Lerner index", "a price ceiling"], 0, "Congress and the administration change spending and taxes. That is separate from the Fed's open-market policy."),
  mcq("fiscal-policy", "fp2", "A tax rebate to households is meant to", ["raise household spending", "shift a firm's marginal cost", "set a price floor", "lower the CPI by law"], 0, "A rebate puts income in buyers' hands. How much spending rises depends on how much of the rebate they spend rather than save."),
  mcq("fiscal-policy", "fp3", "The balanced-budget multiplier says that raising spending and taxes by the same amount", ["still raises output, because the spending hits demand in full and the tax does not", "leaves output unchanged", "is monetary policy", "creates a shortage"], 0, "Government spending adds a dollar of demand per dollar spent. A tax takes a dollar of income, and households cut spending by less than that dollar if they also cut saving."),
];

export function bankForUnit(unit: UnitId): StoredQuestion[] {
  return PRACTICE_BANK.filter((item) => item.unit === unit).map((item) => item.question);
}

export function findBankQuestion(unit: UnitId, questionId: string): StoredQuestion | null {
  return bankForUnit(unit).find((question) => question.id === questionId) ?? null;
}
