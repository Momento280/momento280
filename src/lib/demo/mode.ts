import { useSyncExternalStore } from "react";

// Demo mode: a visit with made-up data that lives only in this browser. Nothing here touches the
// real database, and no real account is signed in.

export type DemoRole = "admin" | "planner" | "cliente";
export const DEMO_ROLES: DemoRole[] = ["admin", "planner", "cliente"];
export const DEMO_SESSION_HOURS = 24;

const KEY = "momento280.demo";
type Session = { startedAt: number; role: DemoRole };

/** A demo visit ends by itself 24 hours after it started. */
export function demoSessionActive(startedAt: number, now: number): boolean {
  return now >= startedAt && now - startedAt < DEMO_SESSION_HOURS * 3_600_000;
}

const isRole = (v: unknown): v is DemoRole => DEMO_ROLES.includes(v as DemoRole);

let cached: Session | null | undefined;
const listeners = new Set<() => void>();
const resets = new Set<() => void>();

function stored(): Session | null {
  if (typeof window === "undefined") return null;
  if (cached === undefined) {
    cached = null;
    try {
      const raw = window.localStorage.getItem(KEY);
      const v = raw ? (JSON.parse(raw) as Partial<Session>) : null;
      if (v && typeof v.startedAt === "number" && isRole(v.role))
        cached = { startedAt: v.startedAt, role: v.role };
    } catch {
      // No storage (private mode): there is simply no demo visit to resume.
    }
  }
  if (cached && !demoSessionActive(cached.startedAt, Date.now())) end();
  return cached;
}

function write(session: Session | null) {
  cached = session;
  try {
    if (session) window.localStorage.setItem(KEY, JSON.stringify(session));
    else window.localStorage.removeItem(KEY);
  } catch {
    // The visit then lasts until the page is reloaded.
  }
  listeners.forEach((l) => l());
}

function end() {
  resets.forEach((r) => r());
  write(null);
}

if (typeof window !== "undefined") {
  // Another tab started or left the demo.
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY) return;
    cached = undefined;
    listeners.forEach((l) => l());
  });
}

export function isDemo(): boolean {
  return stored() !== null;
}

/** The point of view the demo visitor is looking from. */
export function demoRole(): DemoRole {
  return stored()?.role ?? "admin";
}

/** When the current demo visit started; the example dates are placed around it. */
export function demoStartedAt(): number {
  return stored()?.startedAt ?? Date.now();
}

/** Starts a fresh demo visit as the team, with the example data as new. */
export function startDemo(): void {
  resets.forEach((r) => r());
  write({ startedAt: Date.now(), role: "admin" });
}

export function setDemoRole(role: DemoRole): void {
  const s = stored();
  if (s) write({ ...s, role });
}

/** Leaves the demo and forgets everything done in it. */
export function exitDemo(): void {
  if (stored()) end();
}

/** Runs when a demo visit starts over or ends, to drop what it changed. */
export function onDemoReset(reset: () => void): void {
  resets.add(reset);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** The demo point of view, or null outside the demo. Re-renders the caller when it changes. */
export function useDemoRole(): DemoRole | null {
  return useSyncExternalStore(
    subscribe,
    () => stored()?.role ?? null,
    () => null,
  );
}
