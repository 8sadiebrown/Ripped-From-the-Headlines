import type { ArticleRow } from "./store";
import { storyFocus, type StoryFocus } from "./news";

const HOUR = 60 * 60 * 1000;

/** Stories published within this window count as fresh. */
export const FRESH_HOURS = 48;
/** Nothing older than this is ever picked. */
export const MAX_AGE_HOURS = 72;

type Dated = Pick<ArticleRow, "publishedAt" | "fetchedOn">;

/** When the story was published, or the day it was fetched if the feed gave no date. */
export function articleTime(article: Dated): number | null {
  if (article.publishedAt) {
    const t = Date.parse(article.publishedAt);
    if (!Number.isNaN(t)) return t;
  }
  const fetched = Date.parse(`${article.fetchedOn}T12:00:00Z`);
  return Number.isNaN(fetched) ? null : fetched;
}

export function articleAgeHours(article: Dated, now = Date.now()): number {
  const t = articleTime(article);
  if (t == null) return Number.POSITIVE_INFINITY;
  // A feed clock slightly ahead of ours still counts as brand new.
  return Math.max(0, (now - t) / HOUR);
}

export function articleFocus(article: Pick<ArticleRow, "title" | "body">): StoryFocus {
  return storyFocus(`${article.title}\n${article.body}`);
}

/**
 * Order candidate stories for an assignment.
 * - Drops anything older than about 3 days.
 * - If any story from the last 48 hours qualifies, only those are returned.
 * - Inside that pool, stories matching the wanted focus come first, then newer and stronger teaching stories.
 */
export function rankCandidates<T extends ArticleRow>(articles: T[], focus: StoryFocus | null, now = Date.now()): T[] {
  const recent = articles.filter((article) => articleAgeHours(article, now) <= MAX_AGE_HOURS);
  const fresh = recent.filter((article) => articleAgeHours(article, now) <= FRESH_HOURS);
  const pool = fresh.length > 0 ? fresh : recent;
  const focusMiss = (article: T) => (focus && articleFocus(article) !== focus ? 1 : 0);
  return [...pool].sort(
    (a, b) =>
      focusMiss(a) - focusMiss(b) ||
      articleAgeHours(a, now) - articleAgeHours(b, now) ||
      b.teachingScore - a.teachingScore ||
      b.body.length - a.body.length,
  );
}
