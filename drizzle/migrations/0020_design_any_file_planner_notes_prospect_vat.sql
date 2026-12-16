ALTER TABLE public.designs DROP CONSTRAINT designs_file_type_check;
ALTER TABLE public.designs ADD CONSTRAINT designs_file_type_check
  CHECK (file_type = ANY (ARRAY['image'::text, 'pdf'::text, 'ai'::text, 'file'::text]));

ALTER TABLE public.prospects ADD COLUMN vat_percentage numeric NOT NULL DEFAULT 21;
ALTER TABLE public.prospects ADD CONSTRAINT prospects_vat_percentage_check
  CHECK (vat_percentage >= 0 AND vat_percentage <= 100);

ALTER TABLE public.weddings ADD COLUMN planner_notes text;

DROP FUNCTION public.create_wedding_request(text, date, text, integer, jsonb);
CREATE FUNCTION public.create_wedding_request(_name text, _wedding_date date, _venue text, _guests integer, _briefing jsonb, _planner_notes text DEFAULT NULL)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare _wid uuid; _who text;
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'planner') then
    raise exception 'Solo una wedding planner puede solicitar una boda';
  end if;
  if btrim(coalesce(_name, '')) = '' or _wedding_date is null then
    raise exception 'Faltan los nombres de los novios o la fecha de la boda';
  end if;
  if _guests is not null and (_guests < 0 or _guests > 100000) then raise exception 'Número de invitados no válido'; end if;
  if _briefing is not null and (jsonb_typeof(_briefing) <> 'object' or pg_column_size(_briefing) > 20000) then
    raise exception 'Briefing no válido';
  end if;
  insert into public.weddings (name, wedding_date, guests, venue, planner_id, status, briefing, planner_notes)
  values (left(btrim(_name), 200), _wedding_date, _guests, nullif(left(btrim(coalesce(_venue, '')), 300), ''),
          auth.uid(), 'presupuesto_solicitado', coalesce(_briefing, '{}'::jsonb) - 'files',
          nullif(btrim(coalesce(_planner_notes, '')), ''))
  returning id into _wid;
  select full_name into _who from public.profiles where id = auth.uid();
  perform public.notify_admins('wedding_request', 'Nueva petición de boda: ' || left(btrim(_name), 200),
    coalesce(_who, 'Una planner') || ' ha creado la boda con su briefing y espera presupuesto.', 'wedding', _wid,
    'wedding-request-' || _wid);
  return _wid;
end $function$;
REVOKE EXECUTE ON FUNCTION public.create_wedding_request(text, date, text, integer, jsonb, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_wedding_request(text, date, text, integer, jsonb, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_prospect_by_token(p_token uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case when p.status = 'rechazado' then jsonb_build_object('unavailable', true)
  else jsonb_build_object(
    'unavailable', false,
    'contact_name', p.contact_name,
    'wedding_date', p.wedding_date,
    'venue', p.venue,
    'status', p.status,
    'accepted_at', p.accepted_at,
    'vat_percentage', p.vat_percentage,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id,
        'category', i.category,
        'name', i.name,
        'description', i.description,
        'quantity', i.quantity,
        'unit_price', i.unit_price,
        'rejected', i.rejected
      ) order by i.position, i.created_at)
      from public.prospect_budget_items i where i.prospect_id = p.id
    ), '[]'::jsonb)
  ) end
  from public.prospects p
  where p.public_token = p_token
$function$;