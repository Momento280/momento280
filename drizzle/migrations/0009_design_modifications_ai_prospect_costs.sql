-- Designs: .ai files, planner uploads
ALTER TABLE public.designs DROP CONSTRAINT designs_file_type_check;
ALTER TABLE public.designs ADD CONSTRAINT designs_file_type_check CHECK (file_type = ANY (ARRAY['image','pdf','ai']));

DROP POLICY "designs admin insert" ON public.designs;
CREATE POLICY "designs staff insert" ON public.designs FOR INSERT TO authenticated
  WITH CHECK (public.is_wedding_staff(wedding_id));

CREATE OR REPLACE FUNCTION public.can_upload_design(_name text)
 RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
begin
  if _name ~ '^weddings/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/designs/[^/]+$' then
    return public.is_wedding_staff(substring(_name from 10 for 36)::uuid);
  end if;
  return false;
end $function$;
REVOKE EXECUTE ON FUNCTION public.can_upload_design(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_upload_design(text) TO authenticated, service_role;

CREATE POLICY "media staff add design" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'media' AND public.can_upload_design(name));

CREATE OR REPLACE FUNCTION public.design_after_insert()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare _w text; _who text;
begin
  if auth.uid() is null then return null; end if;
  select name into _w from public.weddings where id = new.wedding_id;
  if new.version > 1 then
    perform public.notify_wedding_people(new.wedding_id, 'design_updated', 'Diseño actualizado: ' || new.name,
      'Versión ' || new.version || ' · ' || _w, 'design-' || new.id);
  else
    perform public.notify_wedding_people(new.wedding_id, 'design_new', 'Nuevo diseño: ' || new.name || ' para ' || _w,
      'Ya podéis verlo y comentarlo.', 'design-' || new.id);
  end if;
  if not public.has_role(auth.uid(), 'admin') then
    select full_name into _who from public.profiles where id = auth.uid();
    perform public.notify_admins('design_new', 'Diseño subido por la planner: ' || new.name,
      coalesce(_who, 'Planner') || ' · v' || new.version || ' · ' || _w, 'wedding', new.wedding_id, 'design-admin-' || new.id);
  end if;
  return null;
end $function$;

-- Modification requests
CREATE TABLE public.design_modifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  design_id uuid NOT NULL REFERENCES public.designs(id) ON DELETE CASCADE,
  wedding_id uuid NOT NULL REFERENCES public.weddings(id) ON DELETE CASCADE,
  requested_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  requested_by_name text,
  description text NOT NULL CHECK (btrim(description) <> ''),
  status text NOT NULL DEFAULT 'pending' CHECK (status = ANY (ARRAY['pending','in_progress','completed','rejected'])),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE INDEX design_modifications_design_id_idx ON public.design_modifications (design_id);
CREATE INDEX design_modifications_wedding_id_idx ON public.design_modifications (wedding_id, created_at);
CREATE INDEX design_modifications_requested_by_idx ON public.design_modifications (requested_by);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.design_modifications TO authenticated;
GRANT ALL ON public.design_modifications TO service_role;
ALTER TABLE public.design_modifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "modifications read with access" ON public.design_modifications FOR SELECT TO authenticated
  USING (public.can_access_wedding(wedding_id));
CREATE POLICY "modifications insert own with access" ON public.design_modifications FOR INSERT TO authenticated
  WITH CHECK (requested_by = (select auth.uid()) AND status = 'pending' AND public.can_access_wedding(wedding_id));
CREATE POLICY "modifications admin update" ON public.design_modifications FOR UPDATE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')))
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "modifications delete own pending or admin" ON public.design_modifications FOR DELETE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')) OR (requested_by = (select auth.uid()) AND status = 'pending'));

CREATE OR REPLACE FUNCTION public.design_modification_before_write()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
begin
  if tg_op = 'INSERT' then
    select wedding_id into new.wedding_id from public.designs where id = new.design_id;
    if auth.uid() is not null then
      new.requested_by := auth.uid();
      select full_name into new.requested_by_name from public.profiles where id = auth.uid();
      new.status := 'pending';
    end if;
    new.resolved_at := null;
  else
    new.design_id := old.design_id;
    new.wedding_id := old.wedding_id;
    new.requested_by := old.requested_by;
    if new.status is distinct from old.status then
      new.resolved_at := case when new.status in ('completed','rejected') then now() else null end;
    end if;
  end if;
  return new;
end $function$;
CREATE TRIGGER design_modification_before_write BEFORE INSERT OR UPDATE ON public.design_modifications
  FOR EACH ROW EXECUTE FUNCTION public.design_modification_before_write();

CREATE OR REPLACE FUNCTION public.design_modification_after_write()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare d record; _w text;
begin
  if auth.uid() is null then return null; end if;
  select name, version into d from public.designs where id = new.design_id;
  select name into _w from public.weddings where id = new.wedding_id;
  if tg_op = 'INSERT' then
    if not public.has_role(auth.uid(), 'admin') then
      update public.designs set status = 'cambios_solicitados' where id = new.design_id and status <> 'cambios_solicitados';
      perform public.notify_admins('design_modification', 'Modificación solicitada: ' || d.name,
        coalesce(new.requested_by_name, 'Alguien') || ' · ' || d.name || ' v' || d.version || ' · ' || _w,
        'wedding', new.wedding_id, 'design-mod-' || new.id);
    end if;
  elsif new.status is distinct from old.status and new.requested_by is not null and new.requested_by is distinct from auth.uid() then
    perform public.notify_user(new.requested_by, 'design_modification',
      'Vuestra modificación de ' || d.name || ' está: ' || case new.status
        when 'pending' then 'Pendiente' when 'in_progress' then 'En curso'
        when 'completed' then 'Completada' else 'Rechazada' end,
      d.name || ' v' || d.version || ' · ' || _w, 'wedding', new.wedding_id,
      'design-mod-' || new.id || '-' || new.status || '-' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISS'));
  end if;
  return null;
end $function$;
CREATE TRIGGER design_modification_after_write AFTER INSERT OR UPDATE ON public.design_modifications
  FOR EACH ROW EXECUTE FUNCTION public.design_modification_after_write();

-- Prospect costs
CREATE TABLE public.prospect_item_costs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prospect_item_id uuid NOT NULL REFERENCES public.prospect_budget_items(id) ON DELETE CASCADE,
  cost_type text NOT NULL CHECK (cost_type = ANY (ARRAY['proveedor','horas','material'])),
  description text NOT NULL,
  supplier_id uuid REFERENCES public.suppliers(id) ON DELETE SET NULL,
  quantity numeric NOT NULL DEFAULT 1,
  unit_price numeric NOT NULL DEFAULT 0,
  unit_label text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX prospect_item_costs_item_idx ON public.prospect_item_costs (prospect_item_id);
CREATE INDEX prospect_item_costs_supplier_idx ON public.prospect_item_costs (supplier_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.prospect_item_costs TO authenticated;
GRANT ALL ON public.prospect_item_costs TO service_role;
ALTER TABLE public.prospect_item_costs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage prospect costs" ON public.prospect_item_costs FOR ALL TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')))
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));

CREATE OR REPLACE FUNCTION public.import_prospect_items(_prospect_id uuid, _rows jsonb, _replace boolean)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare r jsonb; _n integer := 0; _name text; _cat text;
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin') then
    raise exception 'Solo el equipo puede importar presupuestos';
  end if;
  if jsonb_typeof(_rows) <> 'array' or jsonb_array_length(_rows) > 500 then
    raise exception 'Presupuesto no válido';
  end if;
  if not exists (select 1 from public.prospects where id = _prospect_id) then raise exception 'Prospecto no encontrado'; end if;
  if _replace then
    delete from public.prospect_budget_items where prospect_id = _prospect_id;
  end if;
  for r in select * from jsonb_array_elements(_rows) loop
    _name := left(btrim(coalesce(r->>'name', '')), 300);
    if _name = '' then continue; end if;
    _cat := r->>'category';
    if _cat is null or _cat <> all (array['welcome','seating_plan','minutas','meseros','senalizacion','otros']) then _cat := 'otros'; end if;
    insert into public.prospect_budget_items (prospect_id, name, category, quantity, unit_price)
    values (_prospect_id, _name, _cat,
      greatest(1, least(100000, coalesce((r->>'quantity')::numeric, 1)))::integer,
      greatest(0, least(10000000, coalesce((r->>'unit_price')::numeric, 0))));
    _n := _n + 1;
  end loop;
  return _n;
end $function$;
REVOKE EXECUTE ON FUNCTION public.import_prospect_items(uuid, jsonb, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.import_prospect_items(uuid, jsonb, boolean) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.convert_prospect_to_wedding(_prospect_id uuid, _name text, _wedding_date date, _guests integer)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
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
  for r in select * from public.prospect_budget_items where prospect_id = _prospect_id order by position, created_at loop
    _pos := _pos + 1;
    insert into public.budget_items (wedding_id, name, category, description, quantity, unit_price, position)
    values (_wid, r.name, r.category, r.description, r.quantity, r.unit_price, _pos)
    returning id into _bid;
    insert into public.budget_item_costs (budget_item_id, cost_type, description, supplier_id, quantity, unit_price, unit_label, notes)
    select _bid, cost_type, description, supplier_id, quantity, unit_price, unit_label, notes
    from public.prospect_item_costs where prospect_item_id = r.id order by created_at;
  end loop;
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