ALTER TABLE public.prospects
  ADD COLUMN IF NOT EXISTS first_reminder_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS second_reminder_sent_at timestamptz;