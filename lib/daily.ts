import { addDays, todayISO } from "./dates";
import { generateAssignmentFromArticle, geminiKey } from "./ai/generate";
import { articleText, fetchEconomicsNews, storyFocus } from "./news";
import { SEEDS } from "./seed-data";
import {
  articlesForGeneration,
  countGenerations,
  countPlays,
  countRecentArticles,
  deleteAssignmentIfUnused,
  extraByOrigin,
  getAssignment,
  getDaily,
  insertAssignment,
  listRecentAssignments,
  logGeneration,
  skipArticle,
  unplayedExtra,
  upsertArticles,
  type ArticleRow,
  type Assignment,
} from "./store";
import { assignmentFocus, preferMicro, type CourseFocus } from "./units";

export const GENERATION_LIMIT = 3;

function pickSeed(day: string) {
  const stamp = Math.abs(Number(day.replaceAll("-", "")));
  const micro = SEEDS.filter((seed) => assignmentFocus(seed.units) === "micro");
  const macro = SEEDS.filter((seed) => assignmentFocus(seed.units) === "macro");
  const pool = stamp % 10 >= 7 && macro.length > 0 ? macro : micro.length > 0 ? micro : SEEDS;
  return pool[stamp % pool.length] ?? SEEDS[0];
}

async function nextFocus(): Promise<CourseFocus> {
  const recent = (await listRecentAssignments(40)).filter((item) => !item.isSeed && item.units.length > 0);
  return preferMicro(recent.length) ? "micro" : "macro";
}

async function chooseArticle(since: string, focus: CourseFocus): Promise<ArticleRow | null> {
  const articles = await articlesForGeneration(since, 12);
  return articles.find((article) => storyFocus(`${article.title}\n${article.body}`) === focus) ?? articles[0] ?? null;
}

async function copySeed(options: {
  id: string;
  kind: "daily" | "extra";
  publishedOn: string | null;
  originId: string;
  createdBy: string | null;
}): Promise<Assignment> {
  const seed = SEEDS.find((item) => item.id === options.originId) ?? SEEDS[0];
  await insertAssignment({
    id: options.id,
    articleId: null,
    originId: seed.id,
    kind: options.kind,
    publishedOn: options.publishedOn,
    headline: seed.headline,
    sourceName: seed.sourceName,
    sourceUrl: seed.sourceUrl,
    summary: seed.summary,
    units: seed.units,
    questions: seed.questions,
    isSeed: true,
    createdBy: options.createdBy,
  });
  const saved = await getAssignment(options.id);
  if (!saved) throw new Error("Could not save the sample assignment.");
  return saved;
}

export async function ensureToday(): Promise<Assignment> {
  const day = todayISO();
  const existing = await getDaily(day);
  if (existing) return existing;
  try {
    return await copySeed({
      id: `sample-${day}`,
      kind: "daily",
      publishedOn: day,
      originId: pickSeed(day).id,
      createdBy: null,
    });
  } catch {
    const again = await getDaily(day);
    if (again) return again;
    throw new Error("Could not open today's edition.");
  }
}

export async function runDailyJob(): Promise<Record<string, unknown>> {
  const day = todayISO();
  const existing = await getDaily(day);
  const { items, notes } = await fetchEconomicsNews();
  const stored = await upsertArticles(items, day);
  if (existing && !existing.isSeed) {
    return { ok: true, skipped: true, reason: "Today's edition is already published.", stored, notes, day };
  }
  const key = geminiKey();
  if (!key) {
    const sample = existing ?? (await ensureToday());
    return {
      ok: true,
      generated: false,
      reason: "GEMINI_API_KEY is not set. Today's edition stays a labeled sample.",
      assignmentId: sample.id,
      stored,
      notes,
      day,
    };
  }
  const since = addDays(day, -3);
  const focus = await nextFocus();
  const tried: string[] = [];
  for (let i = 0; i < 3; i += 1) {
    const article = await chooseArticle(since, focus);
    if (!article) break;
    tried.push(article.title);
    const generated = await generateAssignmentFromArticle(
      {
        title: article.title,
        source: article.source,
        text: articleText(article),
      },
      storyFocus(`${article.title}\n${article.body}`),
    );
    if (!generated.ok) {
      await skipArticle(article.id, generated.reason);
      continue;
    }
    if (existing?.isSeed) {
      const plays = await countPlays(existing.id);
      if (plays > 0) {
        return {
          ok: true,
          generated: false,
          reason: "Students already started today's sample edition, so it was left in place.",
          assignmentId: existing.id,
          stored,
          notes,
          day,
        };
      }
      await deleteAssignmentIfUnused(existing.id);
    }
    const id = crypto.randomUUID();
    await insertAssignment({
      id,
      articleId: article.id,
      originId: null,
      kind: "daily",
      publishedOn: day,
      headline: generated.value.headline,
      sourceName: article.source,
      sourceUrl: article.url,
      summary: generated.value.summary,
      units: generated.value.units,
      questions: generated.value.questions,
      isSeed: false,
      createdBy: null,
    });
    return { ok: true, generated: true, assignmentId: id, headline: generated.value.headline, stored, notes, day };
  }
  const sample = existing ?? (await ensureToday());
  return {
    ok: true,
    generated: false,
    reason: tried.length
      ? "No story produced a valid assignment. Today's sample edition is still in place."
      : "No stored story had enough text to teach from without inventing facts.",
    assignmentId: sample.id,
    stored,
    notes,
    tried,
    day,
  };
}

export type GenerateMoreResult =
  | { ok: true; assignmentId: string; cached: boolean; sample: boolean; remaining: number | null }
  | { ok: false; message: string; remaining: number | null };

export async function generateMore(userId: string): Promise<GenerateMoreResult> {
  const day = todayISO();
  const cached = await unplayedExtra(userId);
  if (cached) {
    return { ok: true, assignmentId: cached.id, cached: true, sample: cached.isSeed, remaining: await remainingFor(userId, day) };
  }
  const key = geminiKey();
  if (!key) {
    const today = await ensureToday();
    const usedOrigins = new Set([today.originId].filter((id): id is string => !!id));
    const existingExtras = (await listRecentAssignments(20)).filter((item) => item.kind === "extra").length;
    const sampleFocus = preferMicro(existingExtras) ? "micro" : "macro";
    const orderedSeeds = [...SEEDS].sort((a, b) => {
      const aMatch = assignmentFocus(a.units) === sampleFocus ? 0 : 1;
      const bMatch = assignmentFocus(b.units) === sampleFocus ? 0 : 1;
      return aMatch - bMatch;
    });
    for (const seed of orderedSeeds) {
      if (usedOrigins.has(seed.id) || seed.id === today.originId) continue;
      const existing = await extraByOrigin(seed.id);
      if (existing) continue;
      const created = await copySeed({
        id: `extra-${seed.id}`,
        kind: "extra",
        publishedOn: null,
        originId: seed.id,
        createdBy: userId,
      });
      return { ok: true, assignmentId: created.id, cached: false, sample: true, remaining: null };
    }
    return {
      ok: false,
      remaining: null,
      message: "The sample stories are already open. Add GEMINI_API_KEY and run the daily fetch to build sets from live articles.",
    };
  }
  const used = await countGenerations(userId, day, "assignment");
  if (used >= GENERATION_LIMIT) {
    return {
      ok: false,
      remaining: 0,
      message: `You have used today's ${GENERATION_LIMIT} new generations. Sets that were already created are still available.`,
    };
  }
  const focus = await nextFocus();
  const article = await chooseArticle(addDays(day, -3), focus);
  if (!article) {
    return {
      ok: false,
      remaining: GENERATION_LIMIT - used,
      message: "No extra story with enough text is waiting. The morning fetch stores articles before a new set can be written.",
    };
  }
  await logGeneration(userId, day, "assignment");
  const generated = await generateAssignmentFromArticle(
    {
      title: article.title,
      source: article.source,
      text: articleText(article),
    },
    storyFocus(`${article.title}\n${article.body}`),
  );
  if (!generated.ok) {
    await skipArticle(article.id, generated.reason);
    return {
      ok: false,
      remaining: GENERATION_LIMIT - used - 1,
      message: generated.offTopic
        ? "That story was not a fit for the course. Try again if you still have a generation left."
        : "The draft did not pass the fact check. Nothing new was saved.",
    };
  }
  const id = crypto.randomUUID();
  await insertAssignment({
    id,
    articleId: article.id,
    originId: null,
    kind: "extra",
    publishedOn: null,
    headline: generated.value.headline,
    sourceName: article.source,
    sourceUrl: article.url,
    summary: generated.value.summary,
    units: generated.value.units,
    questions: generated.value.questions,
    isSeed: false,
    createdBy: userId,
  });
  return { ok: true, assignmentId: id, cached: false, sample: false, remaining: GENERATION_LIMIT - used - 1 };
}

async function remainingFor(userId: string, day: string): Promise<number | null> {
  if (!geminiKey()) return null;
  const used = await countGenerations(userId, day, "assignment");
  return Math.max(0, GENERATION_LIMIT - used);
}

export async function generationStatus(userId: string): Promise<{ hasKey: boolean; remaining: number | null; limit: number; stored: number }> {
  const day = todayISO();
  const hasKey = !!geminiKey();
  const remaining = hasKey ? Math.max(0, GENERATION_LIMIT - (await countGenerations(userId, day, "assignment"))) : null;
  const stored = await countRecentArticles(addDays(day, -3));
  return { hasKey, remaining, limit: GENERATION_LIMIT, stored };
}
