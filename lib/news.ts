import { XMLParser } from "fast-xml-parser";

export type NewsItem = {
  title: string;
  url: string;
  source: string;
  description: string;
  body: string;
  publishedAt: string | null;
  score: number;
};

const FEEDS: Array<{ source: string; url: string }> = [
  { source: "NPR", url: "https://feeds.npr.org/1006/rss.xml" },
  { source: "NPR", url: "https://feeds.npr.org/1017/rss.xml" },
  { source: "CNBC", url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258" },
  { source: "Federal Reserve", url: "https://www.federalreserve.gov/feeds/press_all.xml" },
  { source: "Federal Reserve", url: "https://www.federalreserve.gov/feeds/press_monetary.xml" },
  { source: "BLS", url: "https://www.bls.gov/feed/bls_latest.rss" },
  { source: "BBC", url: "https://feeds.bbci.co.uk/news/business/rss.xml" },
  {
    source: "Reuters",
    url: "https://news.google.com/rss/search?q=site:reuters.com+(inflation+OR+tariff+OR+%22Federal+Reserve%22+OR+GDP+OR+unemployment)&hl=en-US&gl=US&ceid=US:en",
  },
  {
    source: "AP",
    url: "https://news.google.com/rss/search?q=site:apnews.com+(inflation+OR+tariff+OR+%22Federal+Reserve%22+OR+economy+OR+unemployment)&hl=en-US&gl=US&ceid=US:en",
  },
];

const UA = "Mozilla/5.0 (compatible; RippedFromTheHeadlines/1.0; classroom)";
/** BLS blocks generic browser user agents but accepts one that names the app and its site. */
const BLS_UA = "RippedFromTheHeadlines/1.0 (+https://ripped-from-the-headlines.vercel.app)";

const MICRO_KEYWORDS: Array<[RegExp, number]> = [
  [/tariff|quota|subsid/i, 5],
  [/minimum wage|price ceiling|rent control|price floor/i, 5],
  [/elasticit|deadweight|consumer surplus|producer surplus/i, 4],
  [/monopol|antitrust|merger/i, 4],
  [/externality|pollution/i, 4],
  [/supply|demand|shortage/i, 3],
  [/oil|gasoline|housing|wage|rent\b|eggs?/i, 2],
  [/\btax(?:es|ed)?\b/i, 2],
];

const MACRO_KEYWORDS: Array<[RegExp, number]> = [
  [/inflation|consumer price|\bcpi\b|producer price/i, 4],
  [/unemployment|jobs report|payrolls|nonfarm/i, 4],
  [/federal reserve|\bfed\b|\bfomc\b|interest rate|federal funds/i, 4],
  [/\bgdp\b|gross domestic|recession/i, 4],
  [/deficit|fiscal|government spending/i, 3],
  [/exchange rate|phillips/i, 3],
];

export type StoryFocus = "micro" | "macro";

export function focusScores(text: string): { micro: number; macro: number } {
  let micro = 0;
  let macro = 0;
  for (const [pattern, weight] of MICRO_KEYWORDS) {
    if (pattern.test(text)) micro += weight;
  }
  for (const [pattern, weight] of MACRO_KEYWORDS) {
    if (pattern.test(text)) macro += weight;
  }
  return { micro, macro };
}

/** Micro wins a tie. A story is macro only when the macro signals are stronger. */
export function storyFocus(text: string): StoryFocus {
  const { micro, macro } = focusScores(text);
  if (macro > micro && macro >= 4) return "macro";
  return "micro";
}

export function teachingScore(text: string): number {
  const { micro, macro } = focusScores(text);
  return micro * 2 + macro;
}

export function decodeEntities(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, digits: string) => String.fromCharCode(Number(digits)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\s+/g, " ")
    .trim();
}

export function htmlToText(html: string): string {
  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ");
  const region =
    stripped.match(/id="storytext"[\s\S]{0,30000}/i)?.[0] ??
    stripped.match(/id="article"[\s\S]{0,30000}/i)?.[0] ??
    stripped.match(/<article[\s\S]*?<\/article>/i)?.[0] ??
    stripped;
  const paragraphs = [...region.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((match) => decodeEntities(match[1]))
    .filter((paragraph) => paragraph.length > 70 && !/cookie|subscribe|newsletter|sign in|all rights reserved/i.test(paragraph));
  const joined = paragraphs.join("\n\n").trim();
  if (joined.length > 240) return joined.slice(0, 8000);
  return decodeEntities(region).slice(0, 8000);
}

async function fetchText(url: string, timeoutMs = 8000, userAgent = UA): Promise<{ ok: boolean; status: number; text: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "user-agent": userAgent,
        accept: "text/html,application/rss+xml,application/xml,text/xml,*/*",
      },
    });
    const text = await response.text();
    return { ok: response.ok, status: response.status, text };
  } catch {
    return { ok: false, status: 0, text: "" };
  } finally {
    clearTimeout(timer);
  }
}

function asText(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (typeof record["#text"] === "string") return record["#text"];
    if (typeof record["@_href"] === "string") return record["@_href"];
  }
  return "";
}

function publishedIso(value: string): string | null {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

function parseFeed(xml: string, fallbackSource: string): NewsItem[] {
  const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_" });
  let doc: Record<string, unknown>;
  try {
    doc = parser.parse(xml) as Record<string, unknown>;
  } catch {
    return [];
  }
  const rss = doc.rss as Record<string, unknown> | undefined;
  const channel = rss?.channel as Record<string, unknown> | undefined;
  const rawItems = channel?.item ?? (doc.feed as Record<string, unknown> | undefined)?.entry ?? [];
  const items = Array.isArray(rawItems) ? rawItems : [rawItems];
  const parsed: NewsItem[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const title = decodeEntities(asText(record.title));
    const url = asText(record.link).trim();
    if (!title || !url.startsWith("http")) continue;
    const sourceName = decodeEntities(asText(record.source)) || fallbackSource;
    const description = decodeEntities(asText(record.description) || asText(record.summary) || asText(record["content:encoded"]));
    const blob = `${title} ${description}`;
    parsed.push({
      title,
      url,
      source: sourceName || fallbackSource,
      description,
      body: description,
      publishedAt: publishedIso(asText(record.pubDate) || asText(record.published) || asText(record.updated)),
      score: teachingScore(blob),
    });
  }
  return parsed;
}

async function mapPool<T>(items: T[], limit: number, task: (item: T) => Promise<void>): Promise<void> {
  const queue = [...items];
  const workers = Array.from({ length: Math.min(limit, queue.length) }, async () => {
    while (queue.length > 0) {
      const next = queue.shift();
      if (!next) return;
      await task(next);
    }
  });
  await Promise.all(workers);
}

export async function fetchEconomicsNews(): Promise<{ items: NewsItem[]; notes: string[] }> {
  const notes: string[] = [];
  const batches = await Promise.all(
    FEEDS.map(async (feed) => {
      const result = await fetchText(feed.url, 9000, feed.source === "BLS" ? BLS_UA : UA);
      if (!result.ok || !result.text.includes("<")) {
        // BLS is optional: if it still refuses, carry on with the other feeds without a note.
        if (feed.source === "BLS") return [];
        notes.push(`${feed.source} feed unavailable (${result.status || "timeout"}).`);
        return [];
      }
      return parseFeed(result.text, feed.source);
    }),
  );
  const byUrl = new Map<string, NewsItem>();
  for (const item of batches.flat()) {
    const key = item.url.split("?")[0];
    const existing = byUrl.get(key);
    if (!existing || item.score > existing.score) byUrl.set(key, item);
  }
  const items = [...byUrl.values()];
  // Read the article pages of the freshest recent stories, whatever their feed summary scored:
  // the article text often shows the economics angle (many micro stories score 0 from the summary alone).
  const age = (item: NewsItem) => (item.publishedAt ? Date.parse(item.publishedAt) || 0 : 0);
  const recentCutoff = Date.now() - 80 * 3_600_000;
  const toRead = items
    .filter((item) => !item.url.includes("news.google.com") && age(item) >= recentCutoff)
    .sort((a, b) => age(b) - age(a))
    .slice(0, 60);
  await mapPool(toRead, 3, async (item) => {
    const page = await fetchText(item.url, 8000);
    if (!page.ok) return;
    const text = htmlToText(page.text);
    if (text.length > item.body.length + 80) {
      item.body = text;
      item.score = Math.max(item.score, teachingScore(`${item.title} ${text.slice(0, 1500)}`));
    }
  });
  // Fresh stories with enough text come first, so a cap never drops them for older, higher-scoring ones.
  const freshCutoff = Date.now() - 72 * 3_600_000;
  const priority = (item: NewsItem) => (age(item) >= freshCutoff && item.body.length >= 450 ? 1 : 0);
  const kept = items
    .filter((item) => item.score >= 2)
    .sort(
      (a, b) =>
        priority(b) - priority(a) ||
        (priority(a) ? age(b) - age(a) : 0) ||
        b.score - a.score,
    )
    .slice(0, 60);
  return { items: kept, notes };
}

export function articleText(item: Pick<NewsItem, "title" | "description" | "body">): string {
  return [item.title, item.description, item.body].filter(Boolean).join("\n\n");
}
