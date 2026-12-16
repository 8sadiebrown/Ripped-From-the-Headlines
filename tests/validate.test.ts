import { describe, expect, it } from "vitest";
import { significantNumbers, validateModelOutput } from "../lib/ai/validate";

const article =
  "The Bureau of Labor Statistics reported that the Consumer Price Index rose 1.3 percent in June and 9.1 percent over the year ended June. The gasoline index rose 11.2 percent in June. The 12-month increase was the largest since November 1981.";

function validOutput() {
  return {
    onTopic: true,
    focus: "macro",
    headline: "Consumer prices rose 9.1 percent over the year",
    summary:
      "The Bureau of Labor Statistics said the Consumer Price Index rose 1.3 percent in June and 9.1 percent over the year ended June. Gasoline rose 11.2 percent that month. The 12-month increase was the largest since November 1981.",
    units: ["recessions", "monetary-policy"],
    factsUsed: ["rose 1.3 percent in June", "largest since November 1981"],
    comprehension: [
      {
        prompt: "What 12-month inflation rate did the release report for June?",
        modelAnswer: "The Consumer Price Index rose 9.1 percent over the year ended June.",
      },
      {
        prompt: "Which price index rose 11.2 percent during June?",
        modelAnswer: "The gasoline index rose 11.2 percent in June.",
      },
    ],
    analysis: [
      {
        prompt: "Why can a jump in gasoline move the whole Consumer Price Index so much?",
        modelAnswer: "Gasoline has a large weight in the index, and it rose 11.2 percent in a single month.",
        rubric: ["Mentions gasoline's role in the index.", "Uses the 11.2 percent figure from the release."],
      },
      {
        prompt: "Who is hurt when inflation jumps unexpectedly above the rate built into a fixed-rate loan?",
        modelAnswer: "Lenders are hurt because they are repaid in dollars that buy less than they expected.",
        rubric: ["Identifies the lender as the party hurt by unexpected inflation.", "Explains the real value of repayment."],
      },
      {
        prompt: "What should the Federal Reserve do about a 9.1 percent inflation rate, and what is one effect on unemployment or GDP?",
        modelAnswer: "The Fed should raise interest rates so spending slows and inflation falls. A side effect can be slower GDP growth or higher unemployment.",
        rubric: ["Says the Fed should raise interest rates.", "Names an effect on inflation and on unemployment or GDP."],
      },
    ],
    graph: null,
    multipleChoice: [
      {
        prompt: "The 9.1 percent figure in the release is best read as",
        choices: [
          "the 12-month percent change in the Consumer Price Index",
          "the monthly change in real GDP",
          "the unemployment rate for June",
          "the federal funds rate",
        ],
        correctIndex: 0,
        explanation: "The release says the index increased 9.1 percent over the year ended June.",
      },
      {
        prompt: "With inflation at 9.1 percent, the Federal Reserve's usual response is to",
        choices: [
          "raise interest rates to slow spending",
          "cut the policy rate to raise the price level further",
          "set a tariff on gasoline",
          "raise the minimum wage",
        ],
        correctIndex: 0,
        explanation: "High inflation is a reason for the Fed to raise the policy rate so spending and inflation cool.",
      },
      {
        prompt: "The comparison with November 1981 is there to show that",
        choices: [
          "the 12-month increase was unusually large by recent history",
          "the price index fell in 1981",
          "unemployment was zero in 1981",
          "gasoline prices were capped in 1981",
        ],
        correctIndex: 0,
        explanation: "The release calls it the largest 12-month increase since the period ending November 1981.",
      },
    ],
  };
}

describe("validateModelOutput", () => {
  it("accepts a macro assignment with policy questions and no graph", () => {
    const result = validateModelOutput(validOutput(), article);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.focus).toBe("macro");
    expect(result.value.units).toEqual(["recessions", "monetary-policy"]);
    expect(result.value.questions.some((question) => question.kind === "graph")).toBe(false);
    expect(result.value.questions.filter((question) => question.kind === "short")).toHaveLength(5);
    expect(result.value.questions.filter((question) => question.kind === "mcq")).toHaveLength(3);
  });

  it("accepts a micro assignment only when it includes a market graph", () => {
    const output = validOutput();
    output.focus = "micro";
    output.units = ["supply-demand"];
    output.graph = {
      prompt: "Show the gasoline price jump as a left shift of supply and mark the new equilibrium.",
      explanation: "Less supply raises the price and lowers the quantity bought.",
      graphType: "market",
      shifts: [{ curve: "supply", direction: "left" }],
      markEquilibrium: true,
    };
    const result = validateModelOutput(output, article);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const graph = result.value.questions.find((question) => question.kind === "graph");
    expect(graph && graph.kind === "graph" && graph.spec.type).toBe("market");
    expect(graph && graph.kind === "graph" && graph.spec.expect.shifts?.supply).toBe("left");
  });

  it("rejects a micro assignment with no graph and a macro assignment that includes one", () => {
    const missing = validOutput();
    missing.focus = "micro";
    missing.units = ["supply-demand"];
    const missingResult = validateModelOutput(missing, article);
    expect(missingResult.ok).toBe(false);
    if (!missingResult.ok) expect(missingResult.errors.some((error) => /graph/i.test(error))).toBe(true);

    const drawn = validOutput();
    drawn.graph = {
      prompt: "Shift short-run aggregate supply left and mark the new equilibrium.",
      explanation: "This macro draft incorrectly asks for a diagram.",
      graphType: "adas",
      shifts: [{ curve: "sras", direction: "left" }],
      markEquilibrium: true,
    };
    const drawnResult = validateModelOutput(drawn, article);
    expect(drawnResult.ok).toBe(false);
    if (!drawnResult.ok) expect(drawnResult.errors.some((error) => /do not include graphs/i.test(error))).toBe(true);
  });

  it("rejects an off-topic story without treating it as a broken schema", () => {
    const result = validateModelOutput({ onTopic: false, rejectReason: "sports recap" }, article);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.offTopic).toBe(true);
  });

  it("rejects a summary number that is not in the article", () => {
    const output = validOutput();
    output.summary = output.summary.replace("1.3 percent", "5.5 percent");
    const result = validateModelOutput(output, article);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((error) => error.includes("5.5"))).toBe(true);
    expect(result.offTopic).toBe(false);
  });

  it("rejects a headline figure the article does not contain", () => {
    const output = validOutput();
    output.headline = "Consumer prices rose 4 percent over the year";
    const result = validateModelOutput(output, article);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((error) => /not in the article/i.test(error))).toBe(true);
  });

  it("rejects an unknown unit, a thin question set, and a bad graph curve", () => {
    const output = validOutput();
    output.focus = "micro";
    output.units = ["astrology"];
    output.comprehension = output.comprehension.slice(0, 1);
    output.analysis[0].rubric = ["only one criterion here"];
    output.graph = {
      prompt: "Shift demand right and mark the new equilibrium on this market.",
      explanation: "Demand to the right raises price and quantity.",
      graphType: "market",
      shifts: [{ curve: "lras", direction: "left" }],
      markEquilibrium: true,
    };
    output.multipleChoice[0].correctIndex = 7;
    const result = validateModelOutput(output, article);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((error) => /unit/i.test(error))).toBe(true);
    expect(result.errors.some((error) => /comprehension/i.test(error))).toBe(true);
    expect(result.errors.some((error) => /rubric/i.test(error))).toBe(true);
    expect(result.errors.some((error) => /lras/i.test(error))).toBe(true);
    expect(result.errors.some((error) => /correctIndex/i.test(error))).toBe(true);
  });

  it("rejects a fact that was not written in the article", () => {
    const output = validOutput();
    output.factsUsed = ["rose 1.3 percent in June", "the president capped gasoline prices"];
    const result = validateModelOutput(output, article);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((error) => /not in the article/i.test(error))).toBe(true);
  });

  it("rejects a Phillips curve and the other macro diagrams", () => {
    const output = validOutput();
    output.focus = "micro";
    output.units = ["supply-demand"];
    output.graph = {
      prompt: "Shift the Phillips curve and mark the new point on the diagram.",
      explanation: "This is not a diagram the course asks students to draw.",
      graphType: "phillips",
      shifts: [{ curve: "srpc", direction: "right" }],
      markEquilibrium: true,
    };
    const result = validateModelOutput(output, article);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((error) => /Phillips/i.test(error))).toBe(true);
  });

  it("keeps percent amounts and years and ignores tiny bare counts", () => {
    expect(significantNumbers("rose 9.1 percent and $1,200 after 1981")).toEqual([
      "9.1 percent",
      "$1,200",
      "1981",
    ]);
    expect(significantNumbers("answer all 3 parts")).toEqual([]);
  });
});
