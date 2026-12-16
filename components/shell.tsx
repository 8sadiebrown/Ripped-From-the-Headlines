"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { SessionUser } from "@/lib/auth";

function ThemeToggle() {
  const [theme, setTheme] = useState<string | null>(null);
  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  }, []);
  function toggle() {
    const next = (theme === "dark" ? "light" : "dark") as "light" | "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("ripped-theme", next);
    setTheme(next);
  }
  return (
    <button type="button" className="theme-toggle" onClick={toggle} aria-pressed={theme === "dark"}>
      {theme === "dark" ? "Light mode" : "Dark mode"}
    </button>
  );
}

const STUDENT = [
  ["/today", "Today"],
  ["/archive", "Archive"],
  ["/practice", "Practice"],
  ["/progress", "Progress"],
];
const TEACHER = [
  ["/teach", "Classes"],
  ["/today", "Today"],
  ["/archive", "Archive"],
  ["/practice", "Practice"],
];

export function Shell({ user, solo = false, children }: { user: SessionUser | null; solo?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const router = useRouter();
  useEffect(() => setOpen(false), [path]);
  const links = user?.role === "teacher" ? TEACHER : user ? STUDENT : [];

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to content</a>
      <header className="topbar">
        <button type="button" className="menu-btn" aria-expanded={open} aria-controls="sitenav" onClick={() => setOpen((value) => !value)}>
          {open ? "Close" : "Menu"}
        </button>
        <Link href={user ? (user.role === "teacher" ? "/teach" : "/today") : "/"} className="wordmark">
          Ripped From the Headlines
        </Link>
        <ThemeToggle />
      </header>
      <nav id="sitenav" className={open ? "nav open" : "nav"} aria-label="Main">
        <Link href={user ? (user.role === "teacher" ? "/teach" : "/today") : "/"} className="wordmark">
          Ripped From the Headlines
        </Link>
        {links.map(([href, label]) => (
          <Link key={href} href={href} aria-current={path === href || path.startsWith(`${href}/`) ? "page" : undefined}>
            {label}
          </Link>
        ))}
        <Link href="/privacy" aria-current={path === "/privacy" ? "page" : undefined}>Privacy</Link>
        <div className="nav-foot">
          {user ? (
            <>
              <p>{user.name}<br /><span className="muted">{user.role === "teacher" ? "Teacher" : solo ? "On my own" : "Student"}</span></p>
              <button type="button" className="linkish" onClick={logout}>Log out</button>
            </>
          ) : (
            <>
              <Link href="/login">Log in</Link>
              <Link href="/register">Create account</Link>
            </>
          )}
          <ThemeToggle />
        </div>
      </nav>
      <div>
        <main id="main" className="main">{children}</main>
      </div>
    </div>
  );
}
