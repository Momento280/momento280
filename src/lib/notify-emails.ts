import { flushNotificationEmails } from "@/lib/notification-emails.functions";

let timer: ReturnType<typeof setTimeout> | undefined;

/** Asks the server, shortly after a change, to email the notifications that change produced. */
export function emailNotificationsSoon() {
  if (typeof window === "undefined") return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    void flushNotificationEmails().catch(() => undefined);
  }, 2500);
}
