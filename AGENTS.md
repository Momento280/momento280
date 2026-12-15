<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Data access: pages read and write through the browser Supabase client under RLS, with `queryOptions` in `src/lib/queries.ts`; server functions only for work needing the service role (`src/lib/users.functions.ts`). Why: RLS is the single source of access rules for the three roles.
- Roles live in `user_roles` (`admin`, `planner`, `cliente`); wedding access goes through the SQL helpers `can_access_wedding` / `is_wedding_staff`. Why: avoid recursive policies and client-side role trust.
- Team-only pages live under `src/routes/_authenticated/_admin/`; pages shared with planners or couples sit directly under `_authenticated/`.
- Status values are stored as slugs; Spanish labels and option lists live in `src/lib/labels.ts`.
- Business rules that are pure logic (lead inactivity, budget total, template variables) live in `src/lib/rules.ts` with tests in `src/test/rules.test.ts`. Automatic milestones, design versions, seating history and notifications are database triggers.
- All media is private in the `media` bucket (`leads/<id>/`, `weddings/<id>/…`, `products/`) and shown via signed URLs (`src/lib/media.ts`). Why: couples and planners may only see their own wedding's files.
- Notifications are created only in the database (triggers, `import_guests` and `generate_reminders()`), never from the browser. Their emails go out only through `sendPendingNotificationEmails` (`src/lib/notification-emails.server.ts`), which claims `notifications.emailed_at` first, emails only its listed types and skips `@demo.com` addresses; screens call `emailNotificationsSoon()` after a change that notifies.
- Automatic emails to leads go only through `sendLeadEmail` (`src/lib/lead-emails.server.ts`), which claims a `lead_emails` row before sending and releases it on failure; texts come from the `email_templates` table, the layout from `src/lib/email-templates/`. Why: each email reaches a lead at most once, and the team edits the wording without code changes.
- The daily reminders job is a managed HTTP schedule on `/api/public/jobs/lead-reminders` that fires at both UTC hours matching the target Spanish hour; the handler works only when `madridHour()` matches.
- Costs and margins are admin-only at the database (`budget_item_costs` policy) and in the UI (Costes tab, `/rentabilidad`, margin badge); margin maths lives in `src/lib/rules.ts` (`marginsByGroup`, `marginTone`). Why: planners and couples must never receive cost data.
- Seating edits (guests, tables, menus, wedding allergens) are gated by `can_edit_seating()` in the database and `canEditSeating()` in `src/lib/rules.ts`; the lock window is `SEATING_LOCK_DAYS`. Why: both layers must agree on who is locked out near the wedding.
- Guest lists are imported through the `import_guests` RPC (one history line, creates missing tables and menus); files are read in the browser in `src/lib/guest-files.ts`, photos through `readGuestListImage` (Lovable AI Gateway). Parsing into guests is pure logic in `rules.ts` (`readGuestMatrix`, `readGuestLines`).
- A guest's menu is `guests.menu_id` (`wedding_menus`), allergens are `guests.allergen_ids` plus free text in `allergies`; a design's file is `designs.file_path` + `file_type`. `guests.menu` and `designs.image_path` are deprecated.
- Bulk or cascading removals go through RPCs that silence per-row seating logs: `delete_all_guests` (one history line) and `delete_wedding` (admin only; also removes the wedding's appointments and notifications); files under `weddings/<id>/` are removed from the browser after the RPC.
- External budgets are imported through the `import_budget_items` RPC (admin only; add or replace, one notification); spreadsheets via `readBudgetMatrix`, PDFs and images via `readBudgetDocument` (`src/lib/budget-files.ts`); the original file stays at `weddings/<id>/budget/` in `budgets.source_file_path`.
- A budget line's category is `budget_items.category`, copied from the product when a catalogue line is added (planners and couples cannot read products), `otros` when empty; VAT is `budgets.iva_included` with the maths in `vatBreakdown`. Stored prices never include VAT.
- Documents that must keep their name are stored with `uploadFile` (`<uuid>__<name>`) and shown with `mediaFileName`; a moodboard entry can be a PDF (`isPdfPath`), so covers use the first image.
- Appointments are admin-managed (`/calendario`); the daily job emails reminders the day before (`sendAppointmentReminders`). Weddings show there as all-day events from `wedding_date` (`localDay`), not stored as appointments.
- Budget lines are ordered by `position` (insert trigger; reordered only via the `reorder_budget_items` / `reorder_prospect_items` RPCs).
- `budget_items.rejected` changes only via the `set_budget_item_rejected` RPC (planner or couple; a trigger refuses the team); `budgetTotal`, `budgetSections` and `marginsByGroup` skip rejected lines.
- Budget PDF: `src/lib/budget-pdf.ts` (`budgetSections`, `budgetConditions`).
- Prospects (`prospects`, `prospect_budget_items`) are admin-only (`_admin/prospeccion*`) and become weddings only via the `convert_prospect_to_wedding` RPC. Public budget page `/presupuesto/$token` (no account, Spanish only, no `tr()`) uses only the token RPCs (`get_prospect_by_token`, `strike_prospect_item`, `accept_prospect_budget`, `mark_prospect_viewed`). Why: anonymous visitors must never reach tables, costs or notes.
- Leads are deleted via `deleteLeads` (`src/lib/leads.ts`, also clears `leads/<id>/` files); `leads.is_demo` flags seed data.
- The couple photo (`weddings.couple_photo_path`, files in `weddings/<id>/couple/`) is set only via the `set_couple_photo` RPC. Why: planners cannot update weddings.
- Email links: `APP_URL`.
- Wedding status colours: `WEDDING_STATUS_COLORS`; `cancelada` is a status, not a step (`WEDDING_STEPS`). PDF previews: `PdfThumbnail`.
- Design change requests: `design_modifications` (admin sets status); counter `modificationUsage`, per piece name. `CostsPanel`, `ImportBudgetDialog`, `AddLineControls` serve weddings and prospects.
- Invoices: `create_invoice` RPC; trigger numbers and locks on issue; issuer `studio_settings` (read: admin, issued-invoice viewers). `supplier_prices` match, CSV import: `rules.ts`.
- UI text: Spanish in `tr()` (`src/lib/i18n.ts`), English in `translations/en.json` (tested), never at module scope; `labels.ts` has `es`/`en`; language: `profiles.lang`.
