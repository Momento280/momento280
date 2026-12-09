CREATE TABLE public.lead_emails (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  template text NOT NULL,
  status text NOT NULL DEFAULT 'pendiente',
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  UNIQUE (lead_id, template)
);
GRANT SELECT ON public.lead_emails TO authenticated;
GRANT ALL ON public.lead_emails TO service_role;
ALTER TABLE public.lead_emails ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can view lead emails" ON public.lead_emails
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.on_lead_email_sent()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare _lead text; _tpl text;
begin
  if new.status = 'enviado' and old.status is distinct from 'enviado' then
    select contact_name into _lead from public.leads where id = new.lead_id;
    select name into _tpl from public.email_templates where key = new.template;
    perform public.notify_admins('lead_email_sent', 'Email enviado al lead',
      coalesce(_lead, 'Lead') || ' ha recibido el email «' || coalesce(_tpl, new.template) || '»',
      'lead', new.lead_id, 'lead-mail-' || new.id);
    if new.template = 'recordatorio' then
      update public.leads set followup_email_sent_at = now() where id = new.lead_id;
    end if;
  end if;
  return new;
end $$;
REVOKE EXECUTE ON FUNCTION public.on_lead_email_sent() FROM public, anon, authenticated;

CREATE TRIGGER lead_emails_sent AFTER UPDATE ON public.lead_emails
  FOR EACH ROW EXECUTE FUNCTION public.on_lead_email_sent();

GRANT EXECUTE ON FUNCTION public.generate_reminders() TO service_role;

CREATE OR REPLACE FUNCTION public.generate_reminders()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r record; _days integer;
begin
  for r in select * from public.leads where status in ('nuevo','contactado','esperando_respuesta') loop
    _days := floor(extract(epoch from (now() - coalesce(r.last_contact_at, r.created_at))) / 86400);
    if r.status = 'nuevo' and _days >= 3 then
      perform public.notify_admins('lead_stale', 'Lead sin atender',
        r.contact_name || ' lleva ' || _days || ' días sin primer contacto', 'lead', r.id,
        'lead-new-' || r.id || '-' || to_char(coalesce(r.last_contact_at, r.created_at), 'YYYYMMDD'));
    elsif r.status in ('contactado','esperando_respuesta') and _days >= 5 then
      perform public.notify_admins('lead_followup', 'Toca hacer seguimiento',
        r.contact_name || ' lleva ' || _days || ' días sin actividad', 'lead', r.id,
        'lead-follow-' || r.id || '-' || to_char(coalesce(r.last_contact_at, r.created_at), 'YYYYMMDD'));
    end if;
  end loop;
  for r in select m.id, m.title, m.due_date, w.id as wedding_id, w.name
           from public.milestones m join public.weddings w on w.id = m.wedding_id
           where not m.done and m.due_date between current_date and current_date + 3 loop
    perform public.notify_admins('deadline', 'Fecha límite cercana',
      r.title || ' · ' || r.name || ' (' || to_char(r.due_date, 'DD/MM') || ')', 'wedding', r.wedding_id,
      'ms-' || r.id || '-' || to_char(r.due_date, 'YYYYMMDD'));
  end loop;
end $function$;