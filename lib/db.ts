import fs from "fs";
import path from "path";
import { createClient, type Client } from "@libsql/client";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('teacher','student')),
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS classes (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL,
  name TEXT NOT NULL,
  join_code TEXT NOT NULL UNIQUE,
  school_year TEXT,
  archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS enrollments (
  class_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  joined_at TEXT NOT NULL,
  PRIMARY KEY (class_id, user_id)
);
CREATE TABLE IF NOT EXISTS articles (
  id TEXT PRIMARY KEY,
  url TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  source TEXT NOT NULL,
  description TEXT NOT NULL,
  body TEXT NOT NULL,
  published_at TEXT,
  fetched_on TEXT NOT NULL,
  teaching_score INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS assignments (
  id TEXT PRIMARY KEY,
  article_id TEXT,
  origin_id TEXT,
  kind TEXT NOT NULL CHECK(kind IN ('daily','extra')),
  published_on TEXT,
  headline TEXT NOT NULL,
  source_name TEXT NOT NULL,
  source_url TEXT NOT NULL,
  summary TEXT NOT NULL,
  units TEXT NOT NULL,
  questions TEXT NOT NULL,
  is_seed INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_daily_day ON assignments(published_on) WHERE kind = 'daily' AND published_on IS NOT NULL;
CREATE TABLE IF NOT EXISTS class_days (
  class_id TEXT NOT NULL,
  day TEXT NOT NULL,
  assignment_id TEXT NOT NULL,
  headline_override TEXT,
  summary_override TEXT,
  questions_override TEXT,
  PRIMARY KEY (class_id, day)
);
CREATE TABLE IF NOT EXISTS plays (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  assignment_id TEXT NOT NULL,
  class_id TEXT,
  day TEXT,
  mode TEXT NOT NULL CHECK(mode IN ('official','redo','extra')),
  answers TEXT NOT NULL,
  snapshot TEXT NOT NULL,
  auto_score REAL NOT NULL,
  auto_max REAL NOT NULL,
  total_max REAL NOT NULL,
  teacher_score REAL,
  teacher_comment TEXT,
  ai_feedback TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_official_day ON plays(user_id, day) WHERE mode = 'official' AND day IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_extra_once ON plays(user_id, assignment_id) WHERE mode = 'extra';
CREATE TABLE IF NOT EXISTS generations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  day TEXT NOT NULL,
  kind TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS skipped_articles (
  article_id TEXT PRIMARY KEY,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS question_checks (
  user_id TEXT NOT NULL,
  assignment_id TEXT NOT NULL,
  mode TEXT NOT NULL,
  day TEXT NOT NULL DEFAULT '',
  question_id TEXT NOT NULL,
  answer TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, assignment_id, mode, day, question_id)
);
CREATE TABLE IF NOT EXISTS practice_attempts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  unit TEXT NOT NULL,
  question_key TEXT NOT NULL,
  correct INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
`;

let client: Client | null = null;
let ready: Promise<void> | null = null;

function databaseConfig(): { url: string; authToken?: string } {
  const raw = process.env.DATABASE_URL?.trim() || "file:./data/ripped.db";
  const token = process.env.DATABASE_AUTH_TOKEN?.trim();
  if (raw.startsWith("file:")) {
    let filePath = raw.slice("file:".length);
    if (!path.isAbsolute(filePath)) filePath = path.resolve(process.cwd(), filePath);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    return token ? { url: `file:${filePath}`, authToken: token } : { url: `file:${filePath}` };
  }
  return token ? { url: raw, authToken: token } : { url: raw };
}

export function db(): Client {
  if (!client) client = createClient(databaseConfig());
  return client;
}

export function initDb(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await db().executeMultiple(SCHEMA);
    })().catch((error) => {
      ready = null;
      throw error;
    });
  }
  return ready;
}

export type SqlRow = Record<string, unknown>;

export function text(row: SqlRow, key: string): string {
  const value = row[key];
  return value == null ? "" : String(value);
}

export function textOrNull(row: SqlRow, key: string): string | null {
  const value = row[key];
  return value == null || value === "" ? null : String(value);
}

export function numberValue(row: SqlRow, key: string): number {
  const value = row[key];
  if (typeof value === "bigint") return Number(value);
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function numberOrNull(row: SqlRow, key: string): number | null {
  if (row[key] == null) return null;
  return numberValue(row, key);
}
