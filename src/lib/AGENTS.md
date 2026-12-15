# src/lib

- Prospect budget email: `sendProspectBudget` (admin only) reads the recipient from the prospect row, never from the browser. Why: nobody can mail the budget to an arbitrary address.
- Server-side PDFs call `buildBudgetPdf` with `jspdf/dist/jspdf.es.min.js`; when the PDF cannot be drawn or attached the email goes out with the link alone. Why: jsPDF's Node build does not run on the published server.
- Prospect reminders go only through `sendProspectReminder` (`prospect-followups.server.ts`), which writes the reminder date on the prospect before sending and takes it back on failure; when each step is due is `prospectFollowupDue` in `rules.ts`. Why: a reminder reaches a prospect at most once per step.
- The prospect follow-up job is a managed HTTP schedule on `/api/public/jobs/prospect-followups` firing at both UTC hours that can be 10:00 in Spain; the handler works only when `madridHour()` is 10 (or `force`).
