ALTER TABLE public.prospects
  ADD COLUMN public_token uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN budget_viewed_at timestamptz,
  ADD COLUMN accepted_at timestamptz;
CREATE UNIQUE INDEX prospects_public_token_key ON public.prospects (public_token);

ALTER TABLE public.prospect_budget_items ADD COLUMN rejected boolean NOT NULL DEFAULT false;

UPDATE public.prospects SET accepted_at = status_changed_at WHERE status = 'aceptado';

CREATE OR REPLACE FUNCTION public.prospect_before_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.status is distinct from old.status then new.status_changed_at := now(); end if;
  if new.status = 'aceptado' then
    if new.accepted_at is null then new.accepted_at := now(); end if;
  else
    new.accepted_at := null;
  end if;
  return new;
end $function$;

-- What the public page of a budget shows. Never costs, margins, notes or contact details.
CREATE OR REPLACE FUNCTION public.get_prospect_by_token(p_token uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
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

CREATE OR REPLACE FUNCTION public.mark_prospect_viewed(p_token uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  -- The team previewing the link is not the client opening it.
  if auth.uid() is not null and public.has_role(auth.uid(), 'admin') then return; end if;
  update public.prospects set budget_viewed_at = now()
  where public_token = p_token and status <> 'rechazado';
end $function$;

CREATE OR REPLACE FUNCTION public.strike_prospect_item(p_token uuid, item_id uuid, struck boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare _pid uuid; _status text;
begin
  select id, status into _pid, _status from public.prospects where public_token = p_token;
  if _pid is null or _status = 'rechazado' then raise exception 'Este presupuesto ya no está disponible'; end if;
  if _status = 'aceptado' then raise exception 'El presupuesto ya está aceptado'; end if;
  update public.prospect_budget_items i set rejected = coalesce(struck, false)
  where i.id = strike_prospect_item.item_id and i.prospect_id = _pid;
  if not found then raise exception 'Línea no encontrada'; end if;
end $function$;

CREATE OR REPLACE FUNCTION public.accept_prospect_budget(p_token uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.prospects;
begin
  select * into p from public.prospects where public_token = p_token for update;
  if p.id is null or p.status = 'rechazado' then raise exception 'Este presupuesto ya no está disponible'; end if;
  if p.status = 'aceptado' then return; end if;
  if not exists (select 1 from public.prospect_budget_items where prospect_id = p.id and not rejected) then
    raise exception 'El presupuesto no tiene ninguna línea activa';
  end if;
  update public.prospects set status = 'aceptado' where id = p.id;
  perform public.notify_admins('prospect_accepted', p.contact_name || ' ha aceptado su presupuesto',
    'Lo ha aceptado desde el enlace público. Ya puedes convertirlo en boda.', 'prospect', p.id,
    'prospect-accepted-' || p.id || '-' || to_char(now(), 'YYYYMMDD'));
end $function$;

REVOKE EXECUTE ON FUNCTION public.get_prospect_by_token(uuid), public.mark_prospect_viewed(uuid),
  public.strike_prospect_item(uuid, uuid, boolean), public.accept_prospect_budget(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.get_prospect_by_token(uuid), public.mark_prospect_viewed(uuid),
  public.strike_prospect_item(uuid, uuid, boolean), public.accept_prospect_budget(uuid) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.convert_prospect_to_wedding(_prospect_id uuid, _name text, _wedding_date date, _guests integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p public.prospects; _wid uuid; _notes text; r record; _bid uuid; _pos integer := 0;
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin') then
    raise exception 'Solo el equipo puede convertir prospectos';
  end if;
  select * into p from public.prospects where id = _prospect_id for update;
  if p.id is null then raise exception 'Prospecto no encontrado'; end if;
  if p.wedding_id is not null then raise exception 'Este prospecto ya se convirtió en boda'; end if;
  if btrim(coalesce(_name, '')) = '' or _wedding_date is null then raise exception 'Faltan el nombre o la fecha de la boda'; end if;

  insert into public.weddings (name, wedding_date, guests, status)
  values (left(btrim(_name), 200), _wedding_date, _guests, 'presupuesto_aceptado')
  returning id into _wid;

  perform set_config('app.bulk_import', 'on', true);
  perform set_config('app.reject_rpc', 'on', true);
  for r in select * from public.prospect_budget_items where prospect_id = _prospect_id order by position, created_at loop
    _pos := _pos + 1;
    insert into public.budget_items (wedding_id, name, category, description, quantity, unit_price, position)
    values (_wid, r.name, r.category, r.description, r.quantity, r.unit_price, _pos)
    returning id into _bid;
    -- Lines the client struck out on the public page stay struck out in the wedding.
    if r.rejected then update public.budget_items set rejected = true where id = _bid; end if;
    insert into public.budget_item_costs (budget_item_id, cost_type, description, supplier_id, quantity, unit_price, unit_label, notes)
    select _bid, cost_type, description, supplier_id, quantity, unit_price, unit_label, notes
    from public.prospect_item_costs where prospect_item_id = r.id order by created_at;
  end loop;
  perform set_config('app.reject_rpc', 'off', true);
  perform set_config('app.bulk_import', 'off', true);

  _notes := btrim(concat_ws(E'\n',
    'Contacto: ' || concat_ws(' · ', p.contact_name, p.contact_email, p.contact_phone),
    case when coalesce(p.venue, '') <> '' then 'Lugar: ' || p.venue end,
    nullif(p.notes, '')));
  insert into public.wedding_notes (wedding_id, notes) values (_wid, _notes)
  on conflict (wedding_id) do update set notes = excluded.notes;

  update public.prospects set status = 'aceptado', wedding_id = _wid where id = _prospect_id;
  return _wid;
end $function$;