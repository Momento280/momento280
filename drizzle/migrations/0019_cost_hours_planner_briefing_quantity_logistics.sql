-- 1. Work hours on cost lines
alter table public.budget_item_costs
  add column work_hours numeric not null default 0 check (work_hours >= 0),
  add column hour_rate numeric not null default 60 check (hour_rate >= 0);
alter table public.prospect_item_costs
  add column work_hours numeric not null default 0 check (work_hours >= 0),
  add column hour_rate numeric not null default 60 check (hour_rate >= 0);

-- Hourly rate and default hours per piece type: internal, team only
create table public.cost_settings (
  id boolean primary key default true check (id),
  hour_rate numeric not null default 60 check (hour_rate >= 0),
  default_hours jsonb not null default '{"welcome":4,"seating_plan":6,"minutas":3,"meseros":2,"senalizacion":2,"otros":0}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.cost_settings enable row level security;
grant select, update on public.cost_settings to authenticated;
grant all on public.cost_settings to service_role;
create policy "cost settings admin read" on public.cost_settings for select to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));
create policy "cost settings admin update" on public.cost_settings for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.has_role((select auth.uid()), 'admin')));
insert into public.cost_settings (id) values (true);

-- Costs keep their hours when a prospect becomes a wedding
create or replace function public.convert_prospect_to_wedding(_prospect_id uuid, _name text, _wedding_date date, _guests integer)
 returns uuid language plpgsql security definer set search_path to 'public'
as $function$
declare p public.prospects; _wid uuid; _notes text; r record; _bid uuid; _pos integer := 0;
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin') then
    raise exception 'Solo el equipo puede convertir prospectos';
  end if;
  select * into p from public.prospects where id = _prospect_id for update;
  if p.id is null then raise exception 'Prospecto no encontrado'; end if;
  if p.wedding_id is not null then raise exception 'Este prospecto ya se convirtió en boda'; end if;
  if btrim(coalesce(_name, '')) = '' or _wedding_date is null then raise exception 'Faltan el nombre o la fecha de la boda'; end if;

  insert into public.weddings (name, wedding_date, guests, status, venue)
  values (left(btrim(_name), 200), _wedding_date, _guests, 'presupuesto_aceptado', nullif(btrim(coalesce(p.venue, '')), ''))
  returning id into _wid;

  perform set_config('app.bulk_import', 'on', true);
  perform set_config('app.reject_rpc', 'on', true);
  for r in select * from public.prospect_budget_items where prospect_id = _prospect_id order by position, created_at loop
    _pos := _pos + 1;
    insert into public.budget_items (wedding_id, name, category, description, quantity, unit_price, position)
    values (_wid, r.name, r.category, r.description, r.quantity, r.unit_price, _pos)
    returning id into _bid;
    if r.rejected then update public.budget_items set rejected = true where id = _bid; end if;
    insert into public.budget_item_costs (budget_item_id, cost_type, description, supplier_id, quantity, unit_price, unit_label, notes, work_hours, hour_rate)
    select _bid, cost_type, description, supplier_id, quantity, unit_price, unit_label, notes, work_hours, hour_rate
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

-- 3. Planner creates weddings with a briefing
alter table public.weddings add column venue text, add column briefing jsonb;

create or replace function public.create_wedding_request(_name text, _wedding_date date, _venue text, _guests integer, _briefing jsonb)
 returns uuid language plpgsql security definer set search_path to 'public'
as $function$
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
  insert into public.weddings (name, wedding_date, guests, venue, planner_id, status, briefing)
  values (left(btrim(_name), 200), _wedding_date, _guests, nullif(left(btrim(coalesce(_venue, '')), 300), ''),
          auth.uid(), 'presupuesto_solicitado', coalesce(_briefing, '{}'::jsonb) - 'files')
  returning id into _wid;
  select full_name into _who from public.profiles where id = auth.uid();
  perform public.notify_admins('wedding_request', 'Nueva petición de boda: ' || left(btrim(_name), 200),
    coalesce(_who, 'Una planner') || ' ha creado la boda con su briefing y espera presupuesto.', 'wedding', _wid,
    'wedding-request-' || _wid);
  return _wid;
end $function$;
revoke execute on function public.create_wedding_request(text, date, text, integer, jsonb) from public, anon;
grant execute on function public.create_wedding_request(text, date, text, integer, jsonb) to authenticated;

-- Files of the briefing: reference images go to the moodboard, the rest to the briefing's attachments
create or replace function public.add_briefing_files(_wedding_id uuid, _moodboard text[], _files text[])
 returns void language plpgsql security definer set search_path to 'public'
as $function$
declare _p text; _prefix text := 'weddings/' || _wedding_id::text || '/';
begin
  if auth.uid() is null or not public.is_wedding_staff(_wedding_id) then
    raise exception 'No tienes permiso para añadir archivos a esta boda';
  end if;
  foreach _p in array coalesce(_moodboard, '{}') loop
    if _p not like _prefix || 'moodboard/%' then raise exception 'Ruta de archivo no válida'; end if;
  end loop;
  foreach _p in array coalesce(_files, '{}') loop
    if _p not like _prefix || 'briefing/%' then raise exception 'Ruta de archivo no válida'; end if;
  end loop;
  update public.weddings
  set moodboard = moodboard || coalesce(_moodboard, '{}'),
      briefing = jsonb_set(coalesce(briefing, '{}'::jsonb), '{files}',
        coalesce(briefing -> 'files', '[]'::jsonb) || to_jsonb(coalesce(_files, '{}')))
  where id = _wedding_id;
end $function$;
revoke execute on function public.add_briefing_files(uuid, text[], text[]) from public, anon;
grant execute on function public.add_briefing_files(uuid, text[], text[]) to authenticated;

create or replace function public.can_upload_briefing(_name text)
 returns boolean language plpgsql stable security definer set search_path to 'public'
as $function$
begin
  if _name ~ '^weddings/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(moodboard|briefing)/[^/]+$' then
    return public.is_wedding_staff(substring(_name from 10 for 36)::uuid);
  end if;
  return false;
end $function$;
revoke execute on function public.can_upload_briefing(text) from public, anon;
grant execute on function public.can_upload_briefing(text) to authenticated, service_role;
create policy "media staff add briefing" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.can_upload_briefing(name));

-- 4. Planner changes quantities only; history for the team
create table public.budget_changes (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  user_id uuid,
  user_name text,
  description text not null,
  created_at timestamptz not null default now()
);
create index budget_changes_wedding_idx on public.budget_changes (wedding_id, created_at desc);
alter table public.budget_changes enable row level security;
grant select on public.budget_changes to authenticated;
grant all on public.budget_changes to service_role;
create policy "budget changes admin read" on public.budget_changes for select to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));

create or replace function public.set_budget_item_quantity(_item_id uuid, _quantity integer)
 returns void language plpgsql security definer set search_path to 'public'
as $function$
declare i public.budget_items; _w text; _who text;
begin
  if auth.uid() is null then raise exception 'Sin sesión'; end if;
  select * into i from public.budget_items where id = _item_id for update;
  if i.id is null then raise exception 'Línea no encontrada'; end if;
  if not public.has_role(auth.uid(), 'planner')
     or not exists (select 1 from public.weddings w where w.id = i.wedding_id and w.planner_id = auth.uid()) then
    raise exception 'Solo la planner de la boda puede cambiar cantidades';
  end if;
  if _quantity is null or _quantity < 1 or _quantity > 100000 then raise exception 'Cantidad no válida'; end if;
  if _quantity = i.quantity then return; end if;
  perform set_config('app.bulk_import', 'on', true);
  update public.budget_items set quantity = _quantity where id = _item_id;
  perform set_config('app.bulk_import', 'off', true);
  select full_name into _who from public.profiles where id = auth.uid();
  insert into public.budget_changes (wedding_id, user_id, user_name, description)
  values (i.wedding_id, auth.uid(), _who, i.name || ': cantidad de ' || i.quantity || ' a ' || _quantity);
  select name into _w from public.weddings where id = i.wedding_id;
  perform public.notify_admins('budget_quantity_changed', 'Cantidades cambiadas en el presupuesto de ' || _w,
    coalesce(_who, 'La planner') || ' ha cambiado cantidades. Revisa el historial en el presupuesto.', 'wedding', i.wedding_id);
end $function$;
revoke execute on function public.set_budget_item_quantity(uuid, integer) from public, anon;
grant execute on function public.set_budget_item_quantity(uuid, integer) to authenticated;

-- 5. Transport and set-up
create table public.wedding_logistics (
  wedding_id uuid primary key references public.weddings(id) on delete cascade,
  setup_date date,
  setup_time time,
  pickup_time time,
  address text,
  notes text,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
alter table public.wedding_logistics enable row level security;
grant select, insert, update on public.wedding_logistics to authenticated;
grant all on public.wedding_logistics to service_role;
create policy "logistics staff read" on public.wedding_logistics for select to authenticated
  using (public.is_wedding_staff(wedding_id));
create policy "logistics staff insert" on public.wedding_logistics for insert to authenticated
  with check (public.is_wedding_staff(wedding_id));
create policy "logistics staff update" on public.wedding_logistics for update to authenticated
  using (public.is_wedding_staff(wedding_id)) with check (public.is_wedding_staff(wedding_id));

create or replace function public.wedding_logistics_before_write()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
begin
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end $function$;
create trigger wedding_logistics_before_write before insert or update on public.wedding_logistics
  for each row execute function public.wedding_logistics_before_write();

create or replace function public.wedding_logistics_after_write()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
declare _w text; _who text;
begin
  if auth.uid() is null or public.has_role(auth.uid(), 'admin') then return null; end if;
  if tg_op = 'UPDATE' and (new.setup_date, new.setup_time, new.pickup_time, new.address, new.notes)
       is not distinct from (old.setup_date, old.setup_time, old.pickup_time, old.address, old.notes) then
    return null;
  end if;
  select name into _w from public.weddings where id = new.wedding_id;
  select full_name into _who from public.profiles where id = auth.uid();
  perform public.notify_admins('logistics_updated', 'Transporte y montaje actualizados en ' || _w,
    coalesce(_who, 'La planner') || ' ha rellenado o cambiado los datos de montaje.', 'wedding', new.wedding_id);
  return null;
end $function$;
create trigger wedding_logistics_after_write after insert or update on public.wedding_logistics
  for each row execute function public.wedding_logistics_after_write();
revoke execute on function public.wedding_logistics_before_write() from public, anon, authenticated;
revoke execute on function public.wedding_logistics_after_write() from public, anon, authenticated;