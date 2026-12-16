"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

async function postJson(url: string, body: unknown) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as { message?: string; role?: string; solo?: boolean; assignmentId?: string };
  return { ok: response.ok, data };
}

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    const result = await postJson("/api/auth/login", { email: form.get("email"), password: form.get("password") });
    setPending(false);
    if (!result.ok) {
      setError(result.data.message || "Could not log in.");
      return;
    }
    router.push(result.data.role === "teacher" ? "/teach" : "/today");
    router.refresh();
  }
  return (
    <form onSubmit={onSubmit} className="card">
      <label className="field"><span>Email</span><input name="email" type="email" autoComplete="username" required /></label>
      <label className="field"><span>Password</span><input name="password" type="password" autoComplete="current-password" required /></label>
      {error ? <p className="error" role="alert">{error}</p> : null}
      <button className="btn primary" type="submit" disabled={pending}>{pending ? "Checking…" : "Log in"}</button>
    </form>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (form.get("password") !== form.get("confirm")) {
      setError("Those passwords do not match.");
      return;
    }
    setPending(true);
    setError(null);
    const result = await postJson("/api/auth/register", {
      name: form.get("name"),
      email: form.get("email"),
      password: form.get("password"),
      role: form.get("role"),
    });
    setPending(false);
    if (!result.ok) {
      setError(result.data.message || "Could not create the account.");
      return;
    }
    router.push(result.data.role === "teacher" ? "/teach" : result.data.solo ? "/today" : "/join");
    router.refresh();
  }
  return (
    <form onSubmit={onSubmit} className="card">
      <label className="field"><span>Name</span><input name="name" type="text" autoComplete="name" required /></label>
      <label className="field"><span>Email</span><input name="email" type="email" autoComplete="email" required /></label>
      <label className="field"><span>Password</span><input name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
      <label className="field"><span>Confirm password</span><input name="confirm" type="password" autoComplete="new-password" minLength={8} required /></label>
      <fieldset className="choices">
        <legend>I am</legend>
        <label className="choice"><input type="radio" name="role" value="student" defaultChecked /><span><strong>A student</strong><span className="choice-note">I have a class code from my teacher</span></span></label>
        <label className="choice"><input type="radio" name="role" value="solo" /><span><strong>I&apos;m on my own</strong><span className="choice-note">Studying solo, no class</span></span></label>
        <label className="choice"><input type="radio" name="role" value="teacher" /><span><strong>A teacher</strong><span className="choice-note">I run a class and get a join code</span></span></label>
      </fieldset>
      <p className="muted">We store your name and email, and a hash of your password. Answers are kept so a teacher can review them. <a href="/privacy">Privacy note</a></p>
      {error ? <p className="error" role="alert">{error}</p> : null}
      <button className="btn primary" type="submit" disabled={pending}>{pending ? "Creating…" : "Create account"}</button>
    </form>
  );
}

export function JoinForm({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    const result = await postJson("/api/classes/join", { code: form.get("code") });
    setPending(false);
    if (!result.ok) {
      setError(result.data.message || "Could not join.");
      return;
    }
    router.push("/today");
    router.refresh();
  }
  return (
    <form onSubmit={onSubmit} className={compact ? "row" : "card"}>
      <label className="field" style={compact ? { margin: 0, flex: 1 } : undefined}>
        <span>Join code</span>
        <input name="code" type="text" autoCapitalize="characters" autoComplete="off" required />
      </label>
      {error ? <p className="error" role="alert">{error}</p> : null}
      <button className="btn primary" type="submit" disabled={pending}>{pending ? "Joining…" : "Join class"}</button>
    </form>
  );
}

export function CreateClassForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    const result = await postJson("/api/classes", { name: form.get("name"), schoolYear: form.get("schoolYear") });
    setPending(false);
    if (!result.ok) {
      setError(result.data.message || "Could not create the class.");
      return;
    }
    router.refresh();
    (event.target as HTMLFormElement).reset();
  }
  return (
    <form onSubmit={onSubmit} className="card">
      <h2>New class</h2>
      <label className="field"><span>Class name</span><input name="name" type="text" required maxLength={80} /></label>
      <label className="field"><span>School year</span><input name="schoolYear" type="text" placeholder="2026–2027" maxLength={40} /></label>
      {error ? <p className="error" role="alert">{error}</p> : null}
      <button className="btn primary" type="submit" disabled={pending}>{pending ? "Saving…" : "Create class"}</button>
    </form>
  );
}

export function ArchiveButton({ classId, archived }: { classId: string; archived: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  async function go() {
    setPending(true);
    await postJson("/api/classes/archive", { classId, archived: !archived });
    setPending(false);
    router.refresh();
  }
  return <button type="button" className="btn" onClick={go} disabled={pending}>{archived ? "Reopen class" : "Archive class"}</button>;
}

export function ClassSwitcher({ classes, activeId }: { classes: Array<{ id: string; name: string }>; activeId: string | null }) {
  const router = useRouter();
  if (classes.length < 2) return null;
  return (
    <label className="field">
      <span>Class</span>
      <select
        value={activeId ?? classes[0]?.id}
        onChange={async (event) => {
          await postJson("/api/classes/active", { classId: event.target.value });
          router.refresh();
        }}
      >
        {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>
  );
}

export function GenerateButton() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  async function go() {
    setPending(true);
    setError(null);
    const result = await postJson("/api/generate", {});
    setPending(false);
    if (!result.ok || !result.data.assignmentId) {
      setError(result.data.message || "Could not build another set.");
      return;
    }
    router.push(`/play/${result.data.assignmentId}?mode=extra`);
    router.refresh();
  }
  return (
    <div>
      <button type="button" className="btn" onClick={go} disabled={pending}>{pending ? "Building…" : "Generate more"}</button>
      {error ? <p className="error" role="alert">{error}</p> : null}
    </div>
  );
}

export function FeedbackButton({ playId }: { playId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  async function go() {
    setPending(true);
    setError(null);
    const result = await postJson("/api/play/feedback", { playId });
    setPending(false);
    if (!result.ok) {
      setError(result.data.message || "AI feedback is unavailable.");
      return;
    }
    router.refresh();
  }
  return (
    <div>
      <button type="button" className="btn" onClick={go} disabled={pending}>{pending ? "Reading…" : "Ask for AI feedback"}</button>
      {error ? <p className="error" role="alert">{error}</p> : null}
    </div>
  );
}

export function GradeForm({ playId, totalMax, initialScore, initialComment }: { playId: string; totalMax: number; initialScore: number | null; initialComment: string | null }) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const raw = String(form.get("score") ?? "").trim();
    const result = await postJson("/api/teach/grade", {
      playId,
      score: raw === "" ? null : Number(raw),
      comment: form.get("comment"),
    });
    setMessage(result.ok ? "Saved. This grade is the one that counts." : result.data.message || "Could not save.");
    router.refresh();
  }
  return (
    <form onSubmit={onSubmit} className="stack">
      <label className="field">
        <span>Teacher grade, out of {totalMax}</span>
        <input name="score" type="number" min={0} max={totalMax} step="0.5" defaultValue={initialScore ?? ""} />
      </label>
      <label className="field">
        <span>Comment</span>
        <textarea name="comment" defaultValue={initialComment ?? ""} />
      </label>
      {message ? <p role="status">{message}</p> : null}
      <button className="btn primary" type="submit">Save teacher grade</button>
    </form>
  );
}
