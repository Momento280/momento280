-- Leads: demo flag, wider list of sources, clean-up of their notifications when deleted
ALTER TABLE public.leads ADD COLUMN is_demo boolean NOT NULL DEFAULT false;

UPDATE public.leads SET is_demo = true WHERE id IN (
  '11111111-0000-4000-8000-000000000001',
  '11111111-0000-4000-8000-000000000002',
  '11111111-0000-4000-8000-000000000003',
  '11111111-0000-4000-8000-000000000004',
  '11111111-0000-4000-8000-000000000005',
  '11111111-0000-4000-8000-000000000006',
  '1b216e1e-9658-46b6-b989-20b6da636116'
);

ALTER TABLE public.leads DROP CONSTRAINT leads_source_check;
ALTER TABLE public.leads ADD CONSTRAINT leads_source_check
  CHECK (source = ANY (ARRAY['whatsapp'::text, 'email'::text, 'instagram'::text, 'web'::text, 'planner'::text, 'otro'::text]));

CREATE OR REPLACE FUNCTION public.lead_after_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
begin
  delete from public.notifications where entity = 'lead' and entity_id = old.id;
  return old;
end $$;
REVOKE ALL ON FUNCTION public.lead_after_delete() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER lead_after_delete AFTER DELETE ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.lead_after_delete();

-- Weddings: photo of the couple, set by the team or the wedding's planner
ALTER TABLE public.weddings ADD COLUMN couple_photo_path text;

CREATE OR REPLACE FUNCTION public.can_manage_couple_photo(_name text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
begin
  if _name ~ '^weddings/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/couple/[^/]+$' then
    return public.is_wedding_staff(substring(_name from 10 for 36)::uuid);
  end if;
  return false;
end $$;
REVOKE ALL ON FUNCTION public.can_manage_couple_photo(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_couple_photo(text) TO authenticated;

CREATE POLICY "media staff add couple photo" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'media' AND public.can_manage_couple_photo(name));

CREATE POLICY "media staff remove couple photo" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'media' AND public.can_manage_couple_photo(name));

CREATE OR REPLACE FUNCTION public.set_couple_photo(_wedding_id uuid, _path text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
begin
  if not public.is_wedding_staff(_wedding_id) then
    raise exception 'No tienes permiso para cambiar la foto de esta boda';
  end if;
  if _path is not null and _path not like 'weddings/' || _wedding_id::text || '/couple/%' then
    raise exception 'Ruta de foto no válida';
  end if;
  update public.weddings set couple_photo_path = _path where id = _wedding_id;
end $$;
REVOKE ALL ON FUNCTION public.set_couple_photo(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_couple_photo(uuid, text) TO authenticated;