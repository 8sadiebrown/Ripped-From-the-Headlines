import { describe, expect, it } from "vitest";
import { currentStreak } from "../lib/streak";

describe("currentStreak", () => {
  it("counts today when today's edition is done", () => {
    const streak = currentStreak(
      ["2026-12-08", "2026-12-09"],
      ["2026-12-07", "2026-12-08", "2026-12-09"],
      "2026-12-09",
    );
    expect(streak).toEqual({ count: 2, doneToday: true });
  });

  it("keeps yesterday's streak alive until today's edition is finished", () => {
    const streak = currentStreak(
      ["2026-12-07", "2026-12-08"],
      ["2026-12-07", "2026-12-08", "2026-12-09"],
      "2026-12-09",
    );
    expect(streak).toEqual({ count: 2, doneToday: false });
  });

  it("does not let a day with no edition break the streak", () => {
    const streak = currentStreak(
      ["2026-12-07", "2026-12-09"],
      ["2026-12-07", "2026-12-09"],
      "2026-12-09",
    );
    expect(streak.count).toBe(2);
  });

  it("stops at a scheduled day the student missed", () => {
    const streak = currentStreak(["2026-12-09"], ["2026-12-07", "2026-12-08", "2026-12-09"], "2026-12-09");
    expect(streak.count).toBe(1);
  });
});
