import { createHmac, randomBytes, timingSafeEqual, createHash } from "crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { db, initDb, text } from "./db";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: "teacher" | "student";
};

const COOKIE = "ripped_session";
const CLASS_COOKIE = "ripped_class";
const WEEK = 60 * 60 * 24 * 30;

const loginFailures = new Map<string, { count: number; resetAt: number }>();

export function authSecret(): string {
  const secret = process.env.AUTH_SECRET?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET is required in production.");
  }
  return "dev-only-ripped-from-the-headlines";
}

export function safeEqual(a: string, b: string): boolean {
  const left = createHash("sha256").update(a).digest();
  const right = createHash("sha256").update(b).digest();
  return timingSafeEqual(left, right);
}

function sign(sessionId: string): string {
  const signature = createHmac("sha256", authSecret()).update(sessionId).digest("base64url");
  return `${sessionId}.${signature}`;
}

function sessionIdFromCookie(token: string | undefined): string | null {
  if (!token) return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const id = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  const expected = createHmac("sha256", authSecret()).update(id).digest("base64url");
  if (signature.length !== expected.length) return null;
  const ok = timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  return ok ? id : null;
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: WEEK,
  };
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateNewAccount(input: { name: string; email: string; password: string; role: string }): string | null {
  const name = input.name.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 80) return "Enter your name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim()) || input.email.length > 120) return "Enter a valid email address.";
  if (input.password.length < 8 || input.password.length > 72) return "Use a password of 8 to 72 characters.";
  if (input.role !== "teacher" && input.role !== "student" && input.role !== "solo") return "Choose teacher, student, or I'm on my own.";
  return null;
}

function throttleKey(email: string): string {
  return normalizeEmail(email);
}

export function loginThrottled(email: string): boolean {
  const entry = loginFailures.get(throttleKey(email));
  if (!entry) return false;
  if (Date.now() > entry.resetAt) {
    loginFailures.delete(throttleKey(email));
    return false;
  }
  return entry.count >= 8;
}

function noteLoginFailure(email: string) {
  const key = throttleKey(email);
  const current = loginFailures.get(key);
  const now = Date.now();
  if (!current || now > current.resetAt) loginFailures.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
  else current.count += 1;
}

function clearLoginFailure(email: string) {
  loginFailures.delete(throttleKey(email));
}

export async function createUser(input: { name: string; email: string; password: string; role: "teacher" | "student" }): Promise<SessionUser> {
  await initDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const passwordHash = await bcrypt.hash(input.password, 10);
  await db().execute({
    sql: "INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    args: [id, normalizeEmail(input.email), input.name.trim().replace(/\s+/g, " "), passwordHash, input.role, now],
  });
  return { id, email: normalizeEmail(input.email), name: input.name.trim().replace(/\s+/g, " "), role: input.role };
}

export async function authenticate(email: string, password: string): Promise<SessionUser | null> {
  await initDb();
  if (loginThrottled(email)) return null;
  const result = await db().execute({ sql: "SELECT * FROM users WHERE email = ?", args: [normalizeEmail(email)] });
  const row = result.rows[0] as Record<string, unknown> | undefined;
  if (!row) {
    noteLoginFailure(email);
    return null;
  }
  const ok = await bcrypt.compare(password, text(row, "password_hash"));
  if (!ok) {
    noteLoginFailure(email);
    return null;
  }
  clearLoginFailure(email);
  return { id: text(row, "id"), email: text(row, "email"), name: text(row, "name"), role: text(row, "role") === "teacher" ? "teacher" : "student" };
}

export async function startSession(userId: string): Promise<void> {
  await initDb();
  const id = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + WEEK * 1000).toISOString();
  await db().execute({ sql: "INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)", args: [id, userId, expires] });
  const jar = await cookies();
  jar.set(COOKIE, sign(id), cookieOptions());
}

export async function clearSession(): Promise<void> {
  const jar = await cookies();
  const id = sessionIdFromCookie(jar.get(COOKIE)?.value);
  if (id) {
    await initDb();
    await db().execute({ sql: "DELETE FROM sessions WHERE id = ?", args: [id] });
  }
  jar.delete(COOKIE);
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const id = sessionIdFromCookie(jar.get(COOKIE)?.value);
  if (!id) return null;
  await initDb();
  const result = await db().execute({
    sql: `SELECT users.id, users.email, users.name, users.role, sessions.expires_at
          FROM sessions JOIN users ON users.id = sessions.user_id
          WHERE sessions.id = ?`,
    args: [id],
  });
  const row = result.rows[0] as Record<string, unknown> | undefined;
  if (!row) return null;
  if (text(row, "expires_at") < new Date().toISOString()) {
    await db().execute({ sql: "DELETE FROM sessions WHERE id = ?", args: [id] });
    return null;
  }
  return {
    id: text(row, "id"),
    email: text(row, "email"),
    name: text(row, "name"),
    role: text(row, "role") === "teacher" ? "teacher" : "student",
  };
}

export async function getActiveClassId(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(CLASS_COOKIE)?.value ?? null;
}

export async function setActiveClassId(classId: string | null): Promise<void> {
  const jar = await cookies();
  if (!classId) jar.delete(CLASS_COOKIE);
  else jar.set(CLASS_COOKIE, classId, cookieOptions());
}
