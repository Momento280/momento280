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
/** Set when a visit ran out with its screens still open: they stay cut off until the page reloads. */
let expired = false;
let expiry: ReturnType<typeof setTimeout> | undefined;

/** True from the moment a demo visit times out until the page has gone back to the login. */
export function demoExpired(): boolean {
  return expired;
}

/** Ends the visit on time even when nobody touches the page. */
function watch(session: Session | null) {
  clearTimeout(expiry);
  if (!session || typeof window === "undefined") return;
  const left = session.startedAt + DEMO_SESSION_HOURS * 3_600_000 - Date.now();
  expiry = setTimeout(() => void stored(), Math.max(0, left) + 50);
}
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
      watch(cached);
    } catch {
      // No storage (private mode): there is simply no demo visit to resume.
    }
  }
  if (cached && !demoSessionActive(cached.startedAt, Date.now())) {
    // The open demo screens must not carry on against the real data: cut them off and leave.
    expired = true;
    end();
    window.location.replace("/auth");
  }
  return cached;
}

function write(session: Session | null) {
  cached = session;
  watch(session);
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
