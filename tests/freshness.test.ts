import { describe, expect, it } from "vitest";
import { rankCandidates } from "../lib/freshness";
import { extractJson, geminiModel, geminiModelChain } from "../lib/ai/generate";
import type { ArticleRow } from "../lib/store";

const NOW = Date.parse("2026-12-16T12:00:00Z");
const hoursAgo = (h: number) => new Date(NOW - h * 3600_000).toISOString();

function article(id: string, ageHours: number, title: string, score = 5): ArticleRow {
  return {
    id,
    url: `https://example.com/${id}`,
    title,
    source: "Test",
    description: "",
    body: `${title} `.repeat(40),
    publishedAt: hoursAgo(ageHours),
    fetchedOn: "2026-12-16",
    teachingScore: score,
  };
}

describe("rankCandidates", () => {
  it("prefers stories from the last 48 hours over older ones, even with a lower score", () => {
    const ranked = rankCandidates(
      [article("old", 60, "Tariff on imported steel", 20), article("fresh", 30, "Tariff raises lumber prices", 3)],
      null,
      NOW,
    );
    expect(ranked.map((a) => a.id)).toEqual(["fresh"]);
  });

  it("falls back to stories up to about 3 days old when nothing fresh qualifies", () => {
    const ranked = rankCandidates(
      [article("two-and-half", 62, "Minimum wage increase"), article("four-days", 96, "Tariff on steel")],
      null,
      NOW,
    );
    expect(ranked.map((a) => a.id)).toEqual(["two-and-half"]);
  });

  it("puts stories matching the wanted focus first", () => {
    const ranked = rankCandidates(
      [article("macro", 5, "Federal Reserve raises interest rates as inflation stays high"), article("micro", 20, "Tariff on imported steel")],
      "micro",
      NOW,
    );
    expect(ranked[0].id).toBe("micro");
  });
});

describe("extractJson", () => {
  it("reads fenced JSON, surrounding prose, and trailing commas", () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson('Here you go: {"a": [1, 2,], "b": {"c": 3,},} thanks')).toEqual({ a: [1, 2], b: { c: 3 } });
  });
});

describe("gemini models", () => {
  it("defaults to gemini-3.5-flash-lite and falls back to gemini-3.1-flash-lite", () => {
    const saved = process.env.GEMINI_MODEL;
    delete process.env.GEMINI_MODEL;
    expect(geminiModel()).toBe("gemini-3.5-flash-lite");
    expect(geminiModelChain()).toEqual(["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]);
    process.env.GEMINI_MODEL = "gemini-custom";
    expect(geminiModelChain()).toEqual(["gemini-custom", "gemini-3.1-flash-lite"]);
    if (saved === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = saved;
  });
});
