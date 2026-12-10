-- 1. Wedding status: new first step
ALTER TABLE public.weddings DROP CONSTRAINT weddings_status_check;
ALTER TABLE public.weddings ADD CONSTRAINT weddings_status_check CHECK (status = ANY (ARRAY['presupuesto_solicitado'::text, 'presupuesto_aceptado'::text, 'en_diseno'::text, 'disenos_aprobados'::text, 'en_produccion'::text, 'entregado'::text]));
ALTER TABLE public.weddings ALTER COLUMN status SET DEFAULT 'presupuesto_solicitado';

CREATE OR REPLACE FUNCTION public.wedding_status_changed()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
begin
  if new.status is distinct from old.status then
    perform public.notify_wedding_people(new.id, 'wedding_status',
      new.name || ' ha pasado a: ' || case new.status
        when 'presupuesto_solicitado' then 'Presupuesto solicitado'
        when 'presupuesto_aceptado' then 'Presupuesto aceptado' when 'en_diseno' then 'En diseño'
        when 'disenos_aprobados' then 'Diseños aprobados' when 'en_produccion' then 'En producción'
        when 'entregado' then 'Entregado' else new.status end,
      null, 'wedding-status-' || new.id || '-' || new.status || '-' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISS'));
  end if;
  return null;
end $function$;

-- 2. Budget lines: order and "descartada"
ALTER TABLE public.budget_items ADD COLUMN position integer NOT NULL DEFAULT 0;
ALTER TABLE public.budget_items ADD COLUMN rejected boolean NOT NULL DEFAULT false;

UPDATE public.budget_items bi SET position = o.rn
FROM (SELECT id, row_number() OVER (PARTITION BY wedding_id ORDER BY created_at, id) AS rn FROM public.budget_items) o
WHERE o.id = bi.id;

CREATE INDEX budget_items_wedding_position_idx ON public.budget_items (wedding_id, position);

CREATE OR REPLACE FUNCTION public.budget_item_before_insert()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
begin
  if coalesce(new.position, 0) <= 0 then
    select coalesce(max(position), 0) + 1 into new.position from public.budget_items where wedding_id = new.wedding_id;
  end if;
  new.rejected := false;
  return new;
end $function$;
CREATE TRIGGER budget_item_before_insert BEFORE INSERT ON public.budget_items
  FOR EACH ROW EXECUTE FUNCTION public.budget_item_before_insert();

-- Only the RPC below may change "rejected": it is the client's decision, never the team's.
CREATE OR REPLACE FUNCTION public.budget_item_guard_rejected()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
begin
  if new.rejected is distinct from old.rejected
     and coalesce(current_setting('app.reject_rpc', true), 'off') <> 'on' then
    raise exception 'Solo la planner y los novios pueden descartar líneas del presupuesto';
  end if;
  return new;
end $function$;
CREATE TRIGGER budget_item_guard_rejected BEFORE UPDATE ON public.budget_items
  FOR EACH ROW EXECUTE FUNCTION public.budget_item_guard_rejected();

CREATE OR REPLACE FUNCTION public.set_budget_item_rejected(_item_id uuid, _rejected boolean)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare _wid uuid; _w text;
begin
  if auth.uid() is null then raise exception 'Sin sesión'; end if;
  select wedding_id into _wid from public.budget_items where id = _item_id;
  if _wid is null then raise exception 'Línea no encontrada'; end if;
  if public.has_role(auth.uid(), 'admin')
     or not (public.has_role(auth.uid(), 'planner') or public.has_role(auth.uid(), 'cliente'))
     or not public.can_access_wedding(_wid)
     or not public.budget_visible(_wid) then
    raise exception 'Solo la planner y los novios pueden descartar líneas del presupuesto';
  end if;
  perform set_config('app.reject_rpc', 'on', true);
  perform set_config('app.bulk_import', 'on', true);
  update public.budget_items set rejected = coalesce(_rejected, false) where id = _item_id;
  perform set_config('app.bulk_import', 'off', true);
  perform set_config('app.reject_rpc', 'off', true);
  select name into _w from public.weddings where id = _wid;
  perform public.notify_admins('budget_lines_rejected', 'Cambios en las líneas descartadas de ' || _w,
    'La planner o los novios han descartado o recuperado líneas del presupuesto.', 'wedding', _wid,
    'budget-rejected-' || _wid || '-' || to_char(now(), 'YYYYMMDD'));
end $function$;
REVOKE EXECUTE ON FUNCTION public.set_budget_item_rejected(uuid, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_budget_item_rejected(uuid, boolean) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.reorder_budget_items(_wedding_id uuid, _ids uuid[])
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin') then
    raise exception 'Solo el equipo puede ordenar el presupuesto';
  end if;
  perform set_config('app.bulk_import', 'on', true);
  update public.budget_items bi set position = o.ord
  from unnest(_ids) with ordinality as o(id, ord)
  where bi.id = o.id and bi.wedding_id = _wedding_id;
  perform set_config('app.bulk_import', 'off', true);
end $function$;
REVOKE EXECUTE ON FUNCTION public.reorder_budget_items(uuid, uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.reorder_budget_items(uuid, uuid[]) TO authenticated, service_role;

-- 3. Prospects
CREATE TABLE public.prospects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  contact_name text NOT NULL,
  contact_email text,
  contact_phone text,
  wedding_date date,
  venue text,
  guests integer,
  notes text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'nuevo' CHECK (status = ANY (ARRAY['nuevo','presupuesto_enviado','seguimiento','aceptado','rechazado','sin_respuesta'])),
  source text NOT NULL DEFAULT 'otro',
  assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  wedding_id uuid REFERENCES public.weddings(id) ON DELETE SET NULL,
  status_changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX prospects_assigned_to_idx ON public.prospects (assigned_to);
CREATE INDEX prospects_wedding_id_idx ON public.prospects (wedding_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.prospects TO authenticated;
GRANT ALL ON public.prospects TO service_role;
ALTER TABLE public.prospects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage prospects" ON public.prospects FOR ALL TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')))
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));

CREATE OR REPLACE FUNCTION public.prospect_before_update()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
begin
  if new.status is distinct from old.status then new.status_changed_at := now(); end if;
  return new;
end $function$;
CREATE TRIGGER prospect_before_update BEFORE UPDATE ON public.prospects
  FOR EACH ROW EXECUTE FUNCTION public.prospect_before_update();

CREATE TABLE public.prospect_budget_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prospect_id uuid NOT NULL REFERENCES public.prospects(id) ON DELETE CASCADE,
  name text NOT NULL,
  category text CHECK (category IS NULL OR category = ANY (ARRAY['welcome','seating_plan','minutas','meseros','senalizacion','otros'])),
  description text,
  quantity integer NOT NULL DEFAULT 1,
  unit_price numeric NOT NULL DEFAULT 0,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX prospect_budget_items_prospect_idx ON public.prospect_budget_items (prospect_id, position);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.prospect_budget_items TO authenticated;
GRANT ALL ON public.prospect_budget_items TO service_role;
ALTER TABLE public.prospect_budget_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage prospect budget items" ON public.prospect_budget_items FOR ALL TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')))
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));

CREATE OR REPLACE FUNCTION public.prospect_item_before_insert()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
begin
  if coalesce(new.position, 0) <= 0 then
    select coalesce(max(position), 0) + 1 into new.position from public.prospect_budget_items where prospect_id = new.prospect_id;
  end if;
  return new;
end $function$;
CREATE TRIGGER prospect_item_before_insert BEFORE INSERT ON public.prospect_budget_items
  FOR EACH ROW EXECUTE FUNCTION public.prospect_item_before_insert();

CREATE OR REPLACE FUNCTION public.reorder_prospect_items(_prospect_id uuid, _ids uuid[])
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin') then
    raise exception 'Solo el equipo puede ordenar el presupuesto';
  end if;
  update public.prospect_budget_items bi set position = o.ord
  from unnest(_ids) with ordinality as o(id, ord)
  where bi.id = o.id and bi.prospect_id = _prospect_id;
end $function$;
REVOKE EXECUTE ON FUNCTION public.reorder_prospect_items(uuid, uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.reorder_prospect_items(uuid, uuid[]) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.convert_prospect_to_wedding(_prospect_id uuid, _name text, _wedding_date date, _guests integer)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare p public.prospects; _wid uuid; _notes text;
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
  insert into public.budget_items (wedding_id, name, category, description, quantity, unit_price, position)
  select _wid, name, category, description, quantity, unit_price, row_number() over (order by position, created_at)
  from public.prospect_budget_items where prospect_id = _prospect_id;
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
REVOKE EXECUTE ON FUNCTION public.convert_prospect_to_wedding(uuid, text, date, integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.convert_prospect_to_wedding(uuid, text, date, integer) TO authenticated, service_role;