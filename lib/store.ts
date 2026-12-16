import { randomBytes } from "crypto";
import type { AnswerSet, StoredQuestion } from "./questions";
import { SEEDS } from "./seed-data";
import type { NewsItem } from "./news";
import { db, initDb, numberOrNull, numberValue, text, textOrNull, type SqlRow } from "./db";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export type ClassRow = {
  id: string;
  teacherId: string;
  name: string;
  joinCode: string;
  schoolYear: string | null;
  archived: boolean;
  createdAt: string;
};

export type Assignment = {
  id: string;
  articleId: string | null;
  originId: string | null;
  kind: "daily" | "extra";
  publishedOn: string | null;
  headline: string;
  sourceName: string;
  sourceUrl: string;
  summary: string;
  units: string[];
  questions: StoredQuestion[];
  isSeed: boolean;
  createdBy: string | null;
  createdAt: string;
};

export type Snapshot = {
  headline: string;
  sourceName: string;
  sourceUrl: string;
  summary: string;
  units: string[];
  questions: StoredQuestion[];
  isSeed: boolean;
};

export type Play = {
  id: string;
  userId: string;
  assignmentId: string;
  classId: string | null;
  day: string | null;
  mode: "official" | "redo" | "extra";
  answers: AnswerSet;
  snapshot: Snapshot;
  autoScore: number;
  autoMax: number;
  totalMax: number;
  teacherScore: number | null;
  teacherComment: string | null;
  aiFeedback: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ArticleRow = {
  id: string;
  url: string;
  title: string;
  source: string;
  description: string;
  body: string;
  publishedAt: string | null;
  fetchedOn: string;
  teachingScore: number;
};

function parseJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function mapClass(row: SqlRow): ClassRow {
  return {
    id: text(row, "id"),
    teacherId: text(row, "teacher_id"),
    name: text(row, "name"),
    joinCode: text(row, "join_code"),
    schoolYear: textOrNull(row, "school_year"),
    archived: numberValue(row, "archived") === 1,
    createdAt: text(row, "created_at"),
  };
}

function mapAssignment(row: SqlRow): Assignment {
  return {
    id: text(row, "id"),
    articleId: textOrNull(row, "article_id"),
    originId: textOrNull(row, "origin_id"),
    kind: text(row, "kind") === "extra" ? "extra" : "daily",
    publishedOn: textOrNull(row, "published_on"),
    headline: text(row, "headline"),
    sourceName: text(row, "source_name"),
    sourceUrl: text(row, "source_url"),
    summary: text(row, "summary"),
    units: parseJson<string[]>(text(row, "units"), []),
    questions: parseJson<StoredQuestion[]>(text(row, "questions"), []),
    isSeed: numberValue(row, "is_seed") === 1,
    createdBy: textOrNull(row, "created_by"),
    createdAt: text(row, "created_at"),
  };
}

function mapPlay(row: SqlRow): Play {
  return {
    id: text(row, "id"),
    userId: text(row, "user_id"),
    assignmentId: text(row, "assignment_id"),
    classId: textOrNull(row, "class_id"),
    day: textOrNull(row, "day"),
    mode: text(row, "mode") === "extra" ? "extra" : text(row, "mode") === "redo" ? "redo" : "official",
    answers: parseJson<AnswerSet>(text(row, "answers"), { shorts: {}, mcq: {}, graphs: {} }),
    snapshot: parseJson<Snapshot>(text(row, "snapshot"), {
      headline: "",
      sourceName: "",
      sourceUrl: "",
      summary: "",
      units: [],
      questions: [],
      isSeed: false,
    }),
    autoScore: numberValue(row, "auto_score"),
    autoMax: numberValue(row, "auto_max"),
    totalMax: numberValue(row, "total_max"),
    teacherScore: numberOrNull(row, "teacher_score"),
    teacherComment: textOrNull(row, "teacher_comment"),
    aiFeedback: textOrNull(row, "ai_feedback"),
    createdAt: text(row, "created_at"),
    updatedAt: text(row, "updated_at"),
  };
}

let seeded: Promise<void> | null = null;

export async function ready(): Promise<void> {
  await initDb();
  if (!seeded) {
    seeded = (async () => {
      for (const seed of SEEDS) {
        const existing = await db().execute({ sql: "SELECT id FROM assignments WHERE id = ?", args: [seed.id] });
        if (existing.rows.length === 0) {
        await insertAssignment({
          id: seed.id,
          articleId: null,
          originId: null,
          kind: "daily",
          publishedOn: seed.publishedOn,
          headline: seed.headline,
          sourceName: seed.sourceName,
          sourceUrl: seed.sourceUrl,
          summary: seed.summary,
          units: seed.units,
          questions: seed.questions,
          isSeed: true,
          createdBy: null,
        });
        }
        await db().execute({
          sql: `UPDATE assignments
                SET headline = ?, source_name = ?, source_url = ?, summary = ?, units = ?, questions = ?
                WHERE is_seed = 1 AND (id = ? OR origin_id = ?)`,
          args: [
            seed.headline,
            seed.sourceName,
            seed.sourceUrl,
            seed.summary,
            JSON.stringify(seed.units),
            JSON.stringify(seed.questions),
            seed.id,
            seed.id,
          ],
        });
      }
    })().catch((error) => {
      seeded = null;
      throw error;
    });
  }
  await seeded;
}

export async function insertAssignment(input: {
  id: string;
  articleId: string | null;
  originId: string | null;
  kind: "daily" | "extra";
  publishedOn: string | null;
  headline: string;
  sourceName: string;
  sourceUrl: string;
  summary: string;
  units: string[];
  questions: StoredQuestion[];
  isSeed: boolean;
  createdBy: string | null;
}): Promise<void> {
  await db().execute({
    sql: `INSERT INTO assignments
      (id, article_id, origin_id, kind, published_on, headline, source_name, source_url, summary, units, questions, is_seed, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      input.id,
      input.articleId,
      input.originId,
      input.kind,
      input.publishedOn,
      input.headline,
      input.sourceName,
      input.sourceUrl,
      input.summary,
      JSON.stringify(input.units),
      JSON.stringify(input.questions),
      input.isSeed ? 1 : 0,
      input.createdBy,
      new Date().toISOString(),
    ],
  });
}

export async function getAssignment(id: string): Promise<Assignment | null> {
  await ready();
  const result = await db().execute({ sql: "SELECT * FROM assignments WHERE id = ?", args: [id] });
  const row = result.rows[0] as SqlRow | undefined;
  return row ? mapAssignment(row) : null;
}

export async function getDaily(day: string): Promise<Assignment | null> {
  await ready();
  const result = await db().execute({
    sql: "SELECT * FROM assignments WHERE kind = 'daily' AND published_on = ?",
    args: [day],
  });
  const row = result.rows[0] as SqlRow | undefined;
  return row ? mapAssignment(row) : null;
}

export async function listDailies(): Promise<Assignment[]> {
  await ready();
  const result = await db().execute("SELECT * FROM assignments WHERE kind = 'daily' AND published_on IS NOT NULL ORDER BY published_on DESC");
  return result.rows.map((row) => mapAssignment(row as SqlRow));
}

export async function deleteAssignmentIfUnused(id: string): Promise<boolean> {
  const result = await db().execute({
    sql: "DELETE FROM assignments WHERE id = ? AND NOT EXISTS (SELECT 1 FROM plays WHERE assignment_id = ?)",
    args: [id, id],
  });
  return Number(result.rowsAffected) > 0;
}

export async function countPlays(assignmentId: string): Promise<number> {
  const result = await db().execute({ sql: "SELECT COUNT(*) AS n FROM plays WHERE assignment_id = ?", args: [assignmentId] });
  return numberValue(result.rows[0] as SqlRow, "n");
}

export function makeJoinCode(): string {
  const bytes = randomBytes(6);
  return [...bytes].map((byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join("");
}

export async function createClass(teacherId: string, name: string, schoolYear: string | null): Promise<ClassRow> {
  await ready();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const id = crypto.randomUUID();
    const joinCode = makeJoinCode();
    try {
      await db().execute({
        sql: "INSERT INTO classes (id, teacher_id, name, join_code, school_year, archived, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)",
        args: [id, teacherId, name, joinCode, schoolYear, new Date().toISOString()],
      });
      const created = await getClass(id);
      if (!created) throw new Error("Class was not saved.");
      return created;
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (!/unique/i.test(message) || attempt === 4) throw error;
    }
  }
  throw new Error("Could not create a class.");
}

export async function getClass(id: string): Promise<ClassRow | null> {
  await ready();
  const result = await db().execute({ sql: "SELECT * FROM classes WHERE id = ?", args: [id] });
  const row = result.rows[0] as SqlRow | undefined;
  return row ? mapClass(row) : null;
}

export async function classByCode(code: string): Promise<ClassRow | null> {
  await ready();
  const result = await db().execute({ sql: "SELECT * FROM classes WHERE join_code = ?", args: [code.trim().toUpperCase()] });
  const row = result.rows[0] as SqlRow | undefined;
  return row ? mapClass(row) : null;
}

export async function listClassesForTeacher(teacherId: string): Promise<ClassRow[]> {
  await ready();
  const result = await db().execute({
    sql: "SELECT * FROM classes WHERE teacher_id = ? ORDER BY archived ASC, created_at DESC",
    args: [teacherId],
  });
  return result.rows.map((row) => mapClass(row as SqlRow));
}

export async function listClassesForStudent(userId: string): Promise<ClassRow[]> {
  await ready();
  const result = await db().execute({
    sql: `SELECT classes.* FROM classes
          JOIN enrollments ON enrollments.class_id = classes.id
          WHERE enrollments.user_id = ?
          ORDER BY classes.archived ASC, classes.name ASC`,
    args: [userId],
  });
  return result.rows.map((row) => mapClass(row as SqlRow));
}

/** True for a student (or solo learner) who is not enrolled in any class. Teachers are never "on their own". */
export async function isStudyingSolo(user: { id: string; role: string }): Promise<boolean> {
  if (user.role !== "student") return false;
  return (await listClassesForStudent(user.id)).length === 0;
}

export async function setClassArchived(classId: string, teacherId: string, archived: boolean): Promise<void> {
  await ready();
  await db().execute({
    sql: "UPDATE classes SET archived = ? WHERE id = ? AND teacher_id = ?",
    args: [archived ? 1 : 0, classId, teacherId],
  });
}

export async function enroll(classId: string, userId: string): Promise<void> {
  await ready();
  await db().execute({
    sql: "INSERT INTO enrollments (class_id, user_id, joined_at) VALUES (?, ?, ?) ON CONFLICT(class_id, user_id) DO NOTHING",
    args: [classId, userId, new Date().toISOString()],
  });
}

export async function isEnrolled(classId: string, userId: string): Promise<boolean> {
  await ready();
  const result = await db().execute({
    sql: "SELECT 1 AS ok FROM enrollments WHERE class_id = ? AND user_id = ?",
    args: [classId, userId],
  });
  return result.rows.length > 0;
}

export type ClassDay = {
  classId: string;
  day: string;
  assignmentId: string;
  headline: string | null;
  summary: string | null;
  questions: StoredQuestion[] | null;
};

export async function getClassDay(classId: string, day: string): Promise<ClassDay | null> {
  await ready();
  const result = await db().execute({
    sql: "SELECT * FROM class_days WHERE class_id = ? AND day = ?",
    args: [classId, day],
  });
  const row = result.rows[0] as SqlRow | undefined;
  if (!row) return null;
  const questionsRaw = textOrNull(row, "questions_override");
  return {
    classId,
    day,
    assignmentId: text(row, "assignment_id"),
    headline: textOrNull(row, "headline_override"),
    summary: textOrNull(row, "summary_override"),
    questions: questionsRaw ? parseJson<StoredQuestion[]>(questionsRaw, []) : null,
  };
}

export async function clearClassDay(classId: string, day: string): Promise<void> {
  await ready();
  await db().execute({ sql: "DELETE FROM class_days WHERE class_id = ? AND day = ?", args: [classId, day] });
}

export async function saveClassDay(input: ClassDay): Promise<void> {
  await ready();
  await db().execute({
    sql: `INSERT INTO class_days (class_id, day, assignment_id, headline_override, summary_override, questions_override)
          VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(class_id, day) DO UPDATE SET
            assignment_id = excluded.assignment_id,
            headline_override = excluded.headline_override,
            summary_override = excluded.summary_override,
            questions_override = excluded.questions_override`,
    args: [
      input.classId,
      input.day,
      input.assignmentId,
      input.headline,
      input.summary,
      input.questions ? JSON.stringify(input.questions) : null,
    ],
  });
}

export async function resolveDay(classId: string | null, day: string): Promise<Assignment | null> {
  const daily = await getDaily(day);
  if (!classId) return daily;
  const override = await getClassDay(classId, day);
  if (!override) return daily;
  const base = (await getAssignment(override.assignmentId)) ?? daily;
  if (!base) return null;
  return {
    ...base,
    headline: override.headline || base.headline,
    summary: override.summary || base.summary,
    questions: override.questions ?? base.questions,
  };
}

export async function upsertArticles(items: NewsItem[], fetchedOn: string): Promise<number> {
  await ready();
  const now = new Date().toISOString();
  for (const item of items) {
    await db().execute({
      sql: `INSERT INTO articles (id, url, title, source, description, body, published_at, fetched_on, teaching_score, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(url) DO UPDATE SET
              title = excluded.title,
              source = excluded.source,
              description = excluded.description,
              body = CASE WHEN length(excluded.body) > length(articles.body) THEN excluded.body ELSE articles.body END,
              published_at = COALESCE(excluded.published_at, articles.published_at),
              fetched_on = excluded.fetched_on,
              teaching_score = excluded.teaching_score`,
      args: [
        crypto.randomUUID(),
        item.url,
        item.title,
        item.source,
        item.description,
        item.body,
        item.publishedAt,
        fetchedOn,
        item.score,
        now,
      ],
    });
  }
  return items.length;
}

export async function listArticles(limit = 20): Promise<ArticleRow[]> {
  await ready();
  const result = await db().execute({
    sql: "SELECT * FROM articles ORDER BY fetched_on DESC, teaching_score DESC LIMIT ?",
    args: [limit],
  });
  return result.rows.map((row) => {
    const record = row as SqlRow;
    return {
      id: text(record, "id"),
      url: text(record, "url"),
      title: text(record, "title"),
      source: text(record, "source"),
      description: text(record, "description"),
      body: text(record, "body"),
      publishedAt: textOrNull(record, "published_at"),
      fetchedOn: text(record, "fetched_on"),
      teachingScore: numberValue(record, "teaching_score"),
    };
  });
}

export async function countRecentArticles(since: string): Promise<number> {
  await ready();
  const result = await db().execute({ sql: "SELECT COUNT(*) AS n FROM articles WHERE fetched_on >= ?", args: [since] });
  return numberValue(result.rows[0] as SqlRow, "n");
}

function mapArticle(row: SqlRow): ArticleRow {
  return {
    id: text(row, "id"),
    url: text(row, "url"),
    title: text(row, "title"),
    source: text(row, "source"),
    description: text(row, "description"),
    body: text(row, "body"),
    publishedAt: textOrNull(row, "published_at"),
    fetchedOn: text(row, "fetched_on"),
    teachingScore: numberValue(row, "teaching_score"),
  };
}

export async function articlesForGeneration(limit = 60): Promise<ArticleRow[]> {
  await ready();
  const result = await db().execute({
    sql: `SELECT * FROM articles
          WHERE teaching_score >= 2 AND length(body) >= 450
            AND id NOT IN (SELECT article_id FROM assignments WHERE article_id IS NOT NULL)
            AND id NOT IN (SELECT article_id FROM skipped_articles)
          ORDER BY COALESCE(published_at, fetched_on) DESC, teaching_score DESC, length(body) DESC
          LIMIT ?`,
    args: [limit],
  });
  return result.rows.map((row) => mapArticle(row as SqlRow));
}

export async function listRecentAssignments(limit = 30): Promise<Assignment[]> {
  await ready();
  const result = await db().execute({ sql: "SELECT * FROM assignments ORDER BY created_at DESC LIMIT ?", args: [limit] });
  return result.rows.map((row) => mapAssignment(row as SqlRow));
}

export async function unplayedExtra(userId: string): Promise<Assignment | null> {
  await ready();
  const result = await db().execute({
    sql: `SELECT assignments.* FROM assignments
          WHERE kind = 'extra'
            AND NOT EXISTS (
              SELECT 1 FROM plays
              WHERE plays.assignment_id = assignments.id AND plays.user_id = ? AND plays.mode = 'extra'
            )
          ORDER BY created_at ASC LIMIT 1`,
    args: [userId],
  });
  const row = result.rows[0] as SqlRow | undefined;
  return row ? mapAssignment(row) : null;
}

export async function extraByOrigin(originId: string): Promise<Assignment | null> {
  await ready();
  const result = await db().execute({
    sql: "SELECT * FROM assignments WHERE kind = 'extra' AND origin_id = ? LIMIT 1",
    args: [originId],
  });
  const row = result.rows[0] as SqlRow | undefined;
  return row ? mapAssignment(row) : null;
}

export async function officialPlay(userId: string, day: string): Promise<Play | null> {
  await ready();
  const result = await db().execute({
    sql: "SELECT * FROM plays WHERE user_id = ? AND day = ? AND mode = 'official'",
    args: [userId, day],
  });
  const row = result.rows[0] as SqlRow | undefined;
  return row ? mapPlay(row) : null;
}

export async function extraPlay(userId: string, assignmentId: string): Promise<Play | null> {
  await ready();
  const result = await db().execute({
    sql: "SELECT * FROM plays WHERE user_id = ? AND assignment_id = ? AND mode = 'extra'",
    args: [userId, assignmentId],
  });
  const row = result.rows[0] as SqlRow | undefined;
  return row ? mapPlay(row) : null;
}

export async function getPlay(id: string): Promise<Play | null> {
  await ready();
  const result = await db().execute({ sql: "SELECT * FROM plays WHERE id = ?", args: [id] });
  const row = result.rows[0] as SqlRow | undefined;
  return row ? mapPlay(row) : null;
}

export async function completedDays(userId: string): Promise<string[]> {
  await ready();
  const result = await db().execute({
    sql: "SELECT day FROM plays WHERE user_id = ? AND mode = 'official' AND day IS NOT NULL",
    args: [userId],
  });
  return result.rows.map((row) => text(row as SqlRow, "day"));
}

export async function scheduledDays(): Promise<string[]> {
  const dailies = await listDailies();
  return dailies.map((item) => item.publishedOn).filter((day): day is string => !!day);
}

export function snapshotFrom(assignment: Assignment): Snapshot {
  return {
    headline: assignment.headline,
    sourceName: assignment.sourceName,
    sourceUrl: assignment.sourceUrl,
    summary: assignment.summary,
    units: assignment.units,
    questions: assignment.questions,
    isSeed: assignment.isSeed,
  };
}

export async function insertPlay(input: {
  userId: string;
  assignmentId: string;
  classId: string | null;
  day: string | null;
  mode: Play["mode"];
  answers: AnswerSet;
  snapshot: Snapshot;
  autoScore: number;
  autoMax: number;
  totalMax: number;
}): Promise<Play> {
  await ready();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await db().execute({
    sql: `INSERT INTO plays
      (id, user_id, assignment_id, class_id, day, mode, answers, snapshot, auto_score, auto_max, total_max, teacher_score, teacher_comment, ai_feedback, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?)`,
    args: [
      id,
      input.userId,
      input.assignmentId,
      input.classId,
      input.day,
      input.mode,
      JSON.stringify(input.answers),
      JSON.stringify(input.snapshot),
      input.autoScore,
      input.autoMax,
      input.totalMax,
      now,
      now,
    ],
  });
  const play = await getPlay(id);
  if (!play) throw new Error("Could not save the attempt.");
  return play;
}

export type RosterEntry = {
  userId: string;
  name: string;
  email: string;
  play: Play | null;
};

export async function roster(classId: string, day: string): Promise<RosterEntry[]> {
  await ready();
  const result = await db().execute({
    sql: `SELECT users.id AS user_id, users.name AS name, users.email AS email, plays.id AS play_id
          FROM enrollments
          JOIN users ON users.id = enrollments.user_id
          LEFT JOIN plays ON plays.user_id = users.id AND plays.mode = 'official' AND plays.day = ?
          WHERE enrollments.class_id = ?
          ORDER BY users.name`,
    args: [day, classId],
  });
  const entries: RosterEntry[] = [];
  for (const row of result.rows) {
    const record = row as SqlRow;
    const playId = textOrNull(record, "play_id");
    entries.push({
      userId: text(record, "user_id"),
      name: text(record, "name"),
      email: text(record, "email"),
      play: playId ? await getPlay(playId) : null,
    });
  }
  return entries;
}

export async function extraPlaysForClass(classId: string): Promise<Array<Play & { name: string; email: string }>> {
  await ready();
  const result = await db().execute({
    sql: `SELECT plays.*, users.name AS student_name, users.email AS student_email
          FROM plays
          JOIN users ON users.id = plays.user_id
          JOIN enrollments ON enrollments.user_id = plays.user_id AND enrollments.class_id = ?
          WHERE plays.mode = 'extra'
          ORDER BY plays.created_at DESC`,
    args: [classId],
  });
  return result.rows.map((row) => {
    const record = row as SqlRow;
    return { ...mapPlay(record), name: text(record, "student_name"), email: text(record, "student_email") };
  });
}

export async function setTeacherGrade(playId: string, score: number | null, comment: string | null): Promise<void> {
  await ready();
  await db().execute({
    sql: "UPDATE plays SET teacher_score = ?, teacher_comment = ?, updated_at = ? WHERE id = ?",
    args: [score, comment, new Date().toISOString(), playId],
  });
}

export async function setAiFeedback(playId: string, feedback: string): Promise<void> {
  await ready();
  await db().execute({
    sql: "UPDATE plays SET ai_feedback = ?, updated_at = ? WHERE id = ?",
    args: [feedback, new Date().toISOString(), playId],
  });
}

export async function countGenerations(userId: string, day: string, kind: string): Promise<number> {
  await ready();
  const result = await db().execute({
    sql: "SELECT COUNT(*) AS n FROM generations WHERE user_id = ? AND day = ? AND kind = ?",
    args: [userId, day, kind],
  });
  return numberValue(result.rows[0] as SqlRow, "n");
}

export async function logGeneration(userId: string, day: string, kind: string): Promise<void> {
  await ready();
  await db().execute({
    sql: "INSERT INTO generations (id, user_id, day, kind, created_at) VALUES (?, ?, ?, ?, ?)",
    args: [crypto.randomUUID(), userId, day, kind, new Date().toISOString()],
  });
}

export async function skipArticle(articleId: string, reason: string): Promise<void> {
  await ready();
  await db().execute({
    sql: "INSERT INTO skipped_articles (article_id, reason, created_at) VALUES (?, ?, ?) ON CONFLICT(article_id) DO NOTHING",
    args: [articleId, reason.slice(0, 300), new Date().toISOString()],
  });
}

export async function recordPractice(userId: string, unit: string, questionKey: string, correct: boolean): Promise<void> {
  await ready();
  await db().execute({
    sql: "INSERT INTO practice_attempts (id, user_id, unit, question_key, correct, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    args: [crypto.randomUUID(), userId, unit, questionKey, correct ? 1 : 0, new Date().toISOString()],
  });
}

export type Mastery = { unit: string; correct: number; attempted: number };

export async function masteryFor(userId: string): Promise<Mastery[]> {
  await ready();
  const result = await db().execute({
    sql: `SELECT unit, question_key, correct FROM (
            SELECT unit, question_key, correct,
                   ROW_NUMBER() OVER (PARTITION BY unit, question_key ORDER BY created_at DESC) AS rn
            FROM practice_attempts WHERE user_id = ?
          ) WHERE rn = 1`,
    args: [userId],
  });
  const buckets = new Map<string, Mastery>();
  for (const row of result.rows) {
    const record = row as SqlRow;
    const unit = text(record, "unit");
    const bucket = buckets.get(unit) ?? { unit, correct: 0, attempted: 0 };
    bucket.attempted += 1;
    bucket.correct += numberValue(record, "correct") === 1 ? 1 : 0;
    buckets.set(unit, bucket);
  }
  return [...buckets.values()];
}

export type ArchiveQuestion = {
  assignmentId: string;
  question: StoredQuestion;
  story: { headline: string; summary: string; sourceName: string; sourceUrl: string; publishedOn: string | null };
};

export async function questionsFromArchive(unit: string, limit = 6): Promise<ArchiveQuestion[]> {
  const dailies = await listDailies();
  const extras = await db().execute("SELECT * FROM assignments WHERE kind = 'extra' ORDER BY created_at DESC LIMIT 20");
  const all = [...dailies, ...extras.rows.map((row) => mapAssignment(row as SqlRow))];
  const found: ArchiveQuestion[] = [];
  for (const assignment of all) {
    if (!assignment.units.includes(unit)) continue;
    for (const question of assignment.questions) {
      if (question.kind === "short") continue;
      found.push({
        assignmentId: assignment.id,
        question,
        story: {
          headline: assignment.headline,
          summary: assignment.summary,
          sourceName: assignment.sourceName,
          sourceUrl: assignment.sourceUrl,
          publishedOn: assignment.publishedOn,
        },
      });
      if (found.length >= limit) return found;
    }
  }
  return found;
}

/** Answers a student has submitted (locked) question by question in one attempt. */
export async function lockedAnswers(userId: string, assignmentId: string, mode: string, day: string | null): Promise<Map<string, unknown>> {
  await ready();
  const result = await db().execute({
    sql: "SELECT question_id, answer FROM question_checks WHERE user_id = ? AND assignment_id = ? AND mode = ? AND day = ? ORDER BY created_at ASC",
    args: [userId, assignmentId, mode, day ?? ""],
  });
  const map = new Map<string, unknown>();
  for (const row of result.rows) {
    const record = row as SqlRow;
    try {
      map.set(text(record, "question_id"), JSON.parse(text(record, "answer")));
    } catch {
      // ignore unreadable rows
    }
  }
  return map;
}

/** Locks one answer. The first submission wins; later submissions return the stored answer. */
export async function lockAnswer(userId: string, assignmentId: string, mode: string, day: string | null, questionId: string, answer: unknown): Promise<unknown> {
  await ready();
  await db().execute({
    sql: `INSERT INTO question_checks (user_id, assignment_id, mode, day, question_id, answer, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id, assignment_id, mode, day, question_id) DO NOTHING`,
    args: [userId, assignmentId, mode, day ?? "", questionId, JSON.stringify(answer ?? null), new Date().toISOString()],
  });
  const stored = await lockedAnswers(userId, assignmentId, mode, day);
  return stored.get(questionId);
}

export async function clearLockedAnswers(userId: string, assignmentId: string, mode: string, day: string | null): Promise<void> {
  await ready();
  await db().execute({
    sql: "DELETE FROM question_checks WHERE user_id = ? AND assignment_id = ? AND mode = ? AND day = ?",
    args: [userId, assignmentId, mode, day ?? ""],
  });
}
