import { flushNotificationEmails } from "@/lib/notification-emails.functions";
import { isDemo } from "@/lib/demo/mode";

let timer: ReturnType<typeof setTimeout> | undefined;

/** Asks the server, shortly after a change, to email the notifications that change produced. */
export function emailNotificationsSoon() {
  // The demo never sends a real email.
  if (typeof window === "undefined" || isDemo()) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    void flushNotificationEmails().catch(() => undefined);
  }, 2500);
}
