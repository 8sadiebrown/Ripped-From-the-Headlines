import { addDays } from "./dates";

export type Streak = { count: number; doneToday: boolean };

/**
 * Consecutive scheduled days completed, ending today if today is done,
 * otherwise ending yesterday. Days with no published assignment do not
 * break the streak.
 */
export function currentStreak(completedDays: string[], scheduledDays: string[], today: string): Streak {
  const completed = new Set(completedDays);
  const scheduled = new Set(scheduledDays);
  const doneToday = completed.has(today);
  if (scheduled.size === 0) return { count: 0, doneToday };
  const earliest = scheduledDays.reduce((min, day) => (day < min ? day : min));
  let cursor = scheduled.has(today) && !doneToday ? addDays(today, -1) : today;
  let count = 0;
  for (let guard = 0; guard < 800; guard += 1) {
    if (cursor < earliest) break;
    if (!scheduled.has(cursor)) {
      cursor = addDays(cursor, -1);
      continue;
    }
    if (!completed.has(cursor)) break;
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return { count, doneToday };
}
