ALTER TABLE public.leads ADD COLUMN gmail_message_id text, ADD COLUMN email_subject text, ADD COLUMN received_at timestamptz;
ALTER TABLE public.leads ADD CONSTRAINT leads_gmail_message_id_key UNIQUE (gmail_message_id);
ALTER TABLE public.leads DROP CONSTRAINT leads_source_check;
ALTER TABLE public.leads ADD CONSTRAINT leads_source_check CHECK (source IN ('whatsapp','email','instagram','web','planner','otro','gmail'));
COMMENT ON COLUMN public.leads.gmail_message_id IS 'Unique Gmail message identifier used to deduplicate Make deliveries.';