-- ===== 1. Designs: image or PDF =====
ALTER TABLE public.designs ADD COLUMN file_path text, ADD COLUMN file_type text NOT NULL DEFAULT 'image';
UPDATE public.designs SET file_path = image_path WHERE file_path IS NULL;
ALTER TABLE public.designs ADD CONSTRAINT designs_file_type_check CHECK (file_type IN ('image', 'pdf'));
COMMENT ON COLUMN public.designs.image_path IS 'DEPRECATED: replaced by file_path + file_type';

CREATE OR REPLACE FUNCTION public.design_before_insert()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
begin
  select coalesce(max(version), 0) + 1 into new.version
  from public.designs where wedding_id = new.wedding_id and lower(name) = lower(new.name);
  if auth.uid() is not null then new.created_by := auth.uid(); end if;
  if new.file_path is null then new.file_path := new.image_path; end if;
  return new;
end $function$;

-- ===== 2. Seating lock =====
CREATE OR REPLACE FUNCTION public.seating_locked(_wedding_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.weddings w
    where w.id = _wedding_id and w.wedding_date - (now() at time zone 'Europe/Madrid')::date <= 5)
$function$;

CREATE OR REPLACE FUNCTION public.can_edit_seating(_wedding_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  select public.has_role(auth.uid(), 'admin')
    or (public.can_access_wedding(_wedding_id) and not public.seating_locked(_wedding_id))
$function$;

REVOKE EXECUTE ON FUNCTION public.seating_locked(uuid) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.can_edit_seating(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.seating_locked(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_edit_seating(uuid) TO authenticated, service_role;

DROP POLICY "guests staff insert" ON public.guests;
DROP POLICY "guests staff update" ON public.guests;
DROP POLICY "guests staff delete" ON public.guests;
CREATE POLICY "guests insert when editable" ON public.guests FOR INSERT TO authenticated WITH CHECK (public.can_edit_seating(wedding_id));
CREATE POLICY "guests update when editable" ON public.guests FOR UPDATE TO authenticated USING (public.can_edit_seating(wedding_id)) WITH CHECK (public.can_edit_seating(wedding_id));
CREATE POLICY "guests delete when editable" ON public.guests FOR DELETE TO authenticated USING (public.can_edit_seating(wedding_id));

DROP POLICY "tables staff insert" ON public.seating_tables;
DROP POLICY "tables staff update" ON public.seating_tables;
DROP POLICY "tables staff delete" ON public.seating_tables;
CREATE POLICY "tables insert when editable" ON public.seating_tables FOR INSERT TO authenticated WITH CHECK (public.can_edit_seating(wedding_id));
CREATE POLICY "tables update when editable" ON public.seating_tables FOR UPDATE TO authenticated USING (public.can_edit_seating(wedding_id)) WITH CHECK (public.can_edit_seating(wedding_id));
CREATE POLICY "tables delete when editable" ON public.seating_tables FOR DELETE TO authenticated USING (public.can_edit_seating(wedding_id));

-- ===== 3. Menus per wedding =====
CREATE TABLE public.wedding_menus (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id uuid NOT NULL REFERENCES public.weddings(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX wedding_menus_name_idx ON public.wedding_menus (wedding_id, lower(name));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.wedding_menus TO authenticated;
GRANT ALL ON public.wedding_menus TO service_role;
ALTER TABLE public.wedding_menus ENABLE ROW LEVEL SECURITY;
CREATE POLICY "menus read with access" ON public.wedding_menus FOR SELECT TO authenticated USING (public.can_access_wedding(wedding_id));
CREATE POLICY "menus insert when editable" ON public.wedding_menus FOR INSERT TO authenticated WITH CHECK (public.can_edit_seating(wedding_id));
CREATE POLICY "menus update when editable" ON public.wedding_menus FOR UPDATE TO authenticated USING (public.can_edit_seating(wedding_id)) WITH CHECK (public.can_edit_seating(wedding_id));
CREATE POLICY "menus delete when editable" ON public.wedding_menus FOR DELETE TO authenticated USING (public.can_edit_seating(wedding_id));

INSERT INTO public.wedding_menus (wedding_id, name, position)
SELECT w.id, m.name, m.position FROM public.weddings w
CROSS JOIN (VALUES ('Normal', 1), ('Vegetariano', 2), ('Vegano', 3), ('Celíaco', 4), ('Otro', 5)) AS m(name, position);

-- ===== Allergens =====
CREATE TABLE public.allergens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id uuid REFERENCES public.weddings(id) ON DELETE CASCADE,
  name text NOT NULL,
  icon text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX allergens_name_idx ON public.allergens (coalesce(wedding_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.allergens TO authenticated;
GRANT ALL ON public.allergens TO service_role;
ALTER TABLE public.allergens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "allergens read" ON public.allergens FOR SELECT TO authenticated USING (wedding_id IS NULL OR public.can_access_wedding(wedding_id));
CREATE POLICY "allergens insert" ON public.allergens FOR INSERT TO authenticated
  WITH CHECK ((wedding_id IS NULL AND public.has_role(auth.uid(), 'admin')) OR (wedding_id IS NOT NULL AND public.can_edit_seating(wedding_id)));
CREATE POLICY "allergens update" ON public.allergens FOR UPDATE TO authenticated
  USING ((wedding_id IS NULL AND public.has_role(auth.uid(), 'admin')) OR (wedding_id IS NOT NULL AND public.can_edit_seating(wedding_id)))
  WITH CHECK ((wedding_id IS NULL AND public.has_role(auth.uid(), 'admin')) OR (wedding_id IS NOT NULL AND public.can_edit_seating(wedding_id)));
CREATE POLICY "allergens delete" ON public.allergens FOR DELETE TO authenticated
  USING ((wedding_id IS NULL AND public.has_role(auth.uid(), 'admin')) OR (wedding_id IS NOT NULL AND public.can_edit_seating(wedding_id)));

INSERT INTO public.allergens (name, icon) VALUES
  ('Gluten', '🌾'), ('Lactosa', '🥛'), ('Frutos secos', '🌰'), ('Marisco', '🦐'), ('Huevo', '🥚'), ('Soja', '🫘'), ('Pescado', '🐟'),
  ('Apio', '🥬'), ('Mostaza', '🟡'), ('Sésamo', '⚪'), ('Sulfitos', '🍷'), ('Altramuces', '🌼'), ('Moluscos', '🦪'), ('Cacahuetes', '🥜');

ALTER TABLE public.guests
  ADD COLUMN menu_id uuid REFERENCES public.wedding_menus(id) ON DELETE SET NULL,
  ADD COLUMN allergen_ids uuid[] NOT NULL DEFAULT '{}';
COMMENT ON COLUMN public.guests.menu IS 'DEPRECATED: replaced by menu_id (wedding_menus)';
COMMENT ON COLUMN public.guests.allergies IS 'Free text for other allergies; listed allergens live in allergen_ids';

-- ===== Seating history and notifications =====
ALTER TABLE public.notifications ADD COLUMN emailed_at timestamptz;

CREATE OR REPLACE FUNCTION public.notify_wedding_people(_wedding uuid, _type text, _title text, _body text, _dedupe text DEFAULT NULL)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare r record; _actor uuid := auth.uid();
begin
  for r in select planner_id as uid from public.weddings where id = _wedding and planner_id is not null
           union select user_id from public.wedding_clients where wedding_id = _wedding loop
    if r.uid is distinct from _actor then
      perform public.notify_user(r.uid, _type, _title, _body, 'wedding', _wedding,
        case when _dedupe is null then null else _dedupe || '-' || r.uid end);
    end if;
  end loop;
end $function$;
REVOKE EXECUTE ON FUNCTION public.notify_wedding_people(uuid, text, text, text, text) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.log_seating(_wedding uuid, _desc text)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare _uid uuid := auth.uid(); _name text; _w text;
begin
  if _uid is null then return; end if;
  select name into _w from public.weddings where id = _wedding;
  if _w is null then return; end if;
  select full_name into _name from public.profiles where id = _uid;
  insert into public.seating_changes (wedding_id, user_id, user_name, description)
  values (_wedding, _uid, coalesce(nullif(_name, ''), 'Usuario'), _desc);
  if not public.has_role(_uid, 'admin') then
    perform public.notify_admins('seating_change', 'Cambios en el seating',
      coalesce(nullif(_name, ''), 'Alguien') || ' modificó el seating de ' || _w, 'wedding', _wedding, null);
  end if;
  perform public.notify_wedding_people(_wedding, 'seating_change', 'El seating de ' || _w || ' ha sido modificado',
    coalesce(nullif(_name, ''), 'Alguien') || ' ha hecho cambios en invitados o mesas.');
end $function$;

CREATE OR REPLACE FUNCTION public.guest_before_write()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
begin
  if new.menu_id is null and tg_op = 'INSERT' then
    select id into new.menu_id from public.wedding_menus
    where wedding_id = new.wedding_id and lower(name) = case new.menu when 'celiaco' then 'celíaco' else lower(new.menu) end
    limit 1;
  elsif new.menu_id is not null and not exists (select 1 from public.wedding_menus where id = new.menu_id and wedding_id = new.wedding_id) then
    raise exception 'Menú no válido para esta boda';
  end if;
  return new;
end $function$;
CREATE TRIGGER guest_before_write BEFORE INSERT OR UPDATE ON public.guests FOR EACH ROW EXECUTE FUNCTION public.guest_before_write();

CREATE OR REPLACE FUNCTION public.guest_changed()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare _from text; _to text;
begin
  if current_setting('app.bulk_import', true) = 'on' then return null; end if;
  if tg_op = 'INSERT' then
    select name into _to from public.seating_tables where id = new.table_id;
    perform public.log_seating(new.wedding_id, 'Añadió a ' || new.full_name || ' en ' || coalesce(_to, 'sin mesa'));
  elsif tg_op = 'DELETE' then
    perform public.log_seating(old.wedding_id, 'Quitó a ' || old.full_name);
  else
    if new.table_id is distinct from old.table_id then
      select name into _from from public.seating_tables where id = old.table_id;
      select name into _to from public.seating_tables where id = new.table_id;
      perform public.log_seating(new.wedding_id, 'Movió a ' || new.full_name || ' de ' || coalesce(_from, 'sin mesa') || ' a ' || coalesce(_to, 'sin mesa'));
    end if;
    if new.menu_id is distinct from old.menu_id then
      select name into _from from public.wedding_menus where id = old.menu_id;
      select name into _to from public.wedding_menus where id = new.menu_id;
      perform public.log_seating(new.wedding_id, 'Cambió el menú de ' || new.full_name || ': ' || coalesce(_from, 'sin menú') || ' → ' || coalesce(_to, 'sin menú'));
    end if;
    if new.full_name is distinct from old.full_name then
      perform public.log_seating(new.wedding_id, 'Renombró a ' || old.full_name || ' como ' || new.full_name);
    end if;
    if coalesce(new.allergies, '') is distinct from coalesce(old.allergies, '') or new.allergen_ids is distinct from old.allergen_ids then
      perform public.log_seating(new.wedding_id, 'Actualizó las alergias de ' || new.full_name);
    end if;
    if coalesce(new.notes, '') is distinct from coalesce(old.notes, '') then
      perform public.log_seating(new.wedding_id, 'Actualizó las notas de ' || new.full_name);
    end if;
  end if;
  return null;
end $function$;

CREATE OR REPLACE FUNCTION public.seating_table_changed()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
begin
  if current_setting('app.bulk_import', true) = 'on' then return null; end if;
  if tg_op = 'INSERT' then
    perform public.log_seating(new.wedding_id, 'Creó la mesa ' || new.name);
  elsif tg_op = 'DELETE' then
    perform public.log_seating(old.wedding_id, 'Eliminó la mesa ' || old.name);
  elsif new.name is distinct from old.name then
    perform public.log_seating(new.wedding_id, 'Renombró la mesa ' || old.name || ' como ' || new.name);
  end if;
  return null;
end $function$;

-- Backfill guests (history triggers muted for this transaction)
SELECT set_config('app.bulk_import', 'on', true);
UPDATE public.guests g SET menu_id = m.id FROM public.wedding_menus m
WHERE m.wedding_id = g.wedding_id AND lower(m.name) = CASE g.menu WHEN 'celiaco' THEN 'celíaco' ELSE lower(g.menu) END;
UPDATE public.guests g SET allergen_ids = ARRAY[a.id], allergies = NULL FROM public.allergens a
WHERE a.wedding_id IS NULL AND lower(btrim(g.allergies)) = lower(a.name);
SELECT set_config('app.bulk_import', 'off', true);

-- Bulk import in one step
CREATE OR REPLACE FUNCTION public.import_guests(_wedding_id uuid, _rows jsonb)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare r jsonb; _n integer := 0; _table uuid; _menu uuid; _default_menu uuid; _tname text; _mname text; _pos integer;
  _name text; _who text; _w text; _ids uuid[];
begin
  if auth.uid() is null or not public.can_edit_seating(_wedding_id) then
    raise exception 'No puedes modificar el seating de esta boda';
  end if;
  if jsonb_typeof(_rows) <> 'array' or jsonb_array_length(_rows) > 1000 then
    raise exception 'Lista de invitados no válida';
  end if;
  select id into _default_menu from public.wedding_menus where wedding_id = _wedding_id order by position, created_at limit 1;
  perform set_config('app.bulk_import', 'on', true);
  for r in select * from jsonb_array_elements(_rows) loop
    _name := left(btrim(coalesce(r->>'full_name', '')), 200);
    if _name = '' then continue; end if;
    _tname := left(btrim(coalesce(r->>'table', '')), 80);
    _table := null;
    if _tname <> '' then
      select id into _table from public.seating_tables where wedding_id = _wedding_id and lower(name) = lower(_tname) limit 1;
      if _table is null then
        select coalesce(max(position), 0) + 1 into _pos from public.seating_tables where wedding_id = _wedding_id;
        insert into public.seating_tables (wedding_id, name, position) values (_wedding_id, _tname, _pos) returning id into _table;
      end if;
    end if;
    _mname := left(btrim(coalesce(r->>'menu', '')), 80);
    _menu := _default_menu;
    if _mname <> '' then
      select id into _menu from public.wedding_menus where wedding_id = _wedding_id and lower(name) = lower(_mname) limit 1;
      if _menu is null then
        select coalesce(max(position), 0) + 1 into _pos from public.wedding_menus where wedding_id = _wedding_id;
        insert into public.wedding_menus (wedding_id, name, position) values (_wedding_id, _mname, _pos) returning id into _menu;
      end if;
    end if;
    select coalesce(array_agg(a.id), '{}') into _ids from public.allergens a
    where (a.wedding_id is null or a.wedding_id = _wedding_id)
      and a.id::text in (select jsonb_array_elements_text(coalesce(r->'allergen_ids', '[]'::jsonb)));
    insert into public.guests (wedding_id, table_id, full_name, menu_id, allergen_ids, allergies, notes)
    values (_wedding_id, _table, _name, _menu, _ids,
      nullif(left(btrim(coalesce(r->>'allergies', '')), 300), ''), nullif(left(btrim(coalesce(r->>'notes', '')), 500), ''));
    _n := _n + 1;
  end loop;
  perform set_config('app.bulk_import', 'off', true);
  if _n > 0 then
    perform public.log_seating(_wedding_id, 'Importó ' || _n || ' invitados desde un archivo');
    if not public.has_role(auth.uid(), 'admin') then
      select full_name into _who from public.profiles where id = auth.uid();
      select name into _w from public.weddings where id = _wedding_id;
      perform public.notify_admins('guests_imported', 'Invitados importados',
        coalesce(nullif(_who, ''), 'Alguien') || ' ha importado ' || _n || ' invitados en ' || _w, 'wedding', _wedding_id,
        'import-' || _wedding_id || '-' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISSMS'));
    end if;
  end if;
  return _n;
end $function$;
REVOKE EXECUTE ON FUNCTION public.import_guests(uuid, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.import_guests(uuid, jsonb) TO authenticated;

-- New weddings start with the default menus
CREATE OR REPLACE FUNCTION public.wedding_after_insert()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
begin
  insert into public.milestones (wedding_id, title, due_date, auto_key) values
    (new.id, 'Recibir listado de invitados', new.wedding_date - 15, 'guest_list'),
    (new.id, 'Artes finales listos', new.wedding_date - 7, 'final_art'),
    (new.id, 'Entrega de material', new.wedding_date - 2, 'delivery');
  insert into public.budgets (wedding_id) values (new.id) on conflict do nothing;
  insert into public.wedding_notes (wedding_id) values (new.id) on conflict do nothing;
  insert into public.wedding_menus (wedding_id, name, position) values
    (new.id, 'Normal', 1), (new.id, 'Vegetariano', 2), (new.id, 'Vegano', 3), (new.id, 'Celíaco', 4), (new.id, 'Otro', 5);
  return null;
end $function$;

-- Designs: new piece vs new version
CREATE OR REPLACE FUNCTION public.design_after_insert()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare _w text;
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
  return null;
end $function$;

-- Comments: everyone in the wedding except the author
CREATE OR REPLACE FUNCTION public.comment_after_insert()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare _w text; _d text;
begin
  if auth.uid() is null then return null; end if;
  select name into _w from public.weddings where id = new.wedding_id;
  select name into _d from public.designs where id = new.design_id;
  if not public.has_role(auth.uid(), 'admin') then
    perform public.notify_admins('design_comment', 'Nuevo comentario en ' || _d,
      coalesce(new.author_name, 'Alguien') || ' · ' || _w, 'wedding', new.wedding_id, null);
  end if;
  perform public.notify_wedding_people(new.wedding_id, 'design_comment', 'Nuevo comentario en ' || _d,
    coalesce(new.author_name, 'Alguien') || ' · ' || _w);
  return null;
end $function$;

-- Budget sent / changed
CREATE OR REPLACE FUNCTION public.budget_status_changed()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare _w text;
begin
  if old.status = 'borrador' and new.status = 'enviado' then
    select name into _w from public.weddings where id = new.wedding_id;
    perform public.notify_wedding_people(new.wedding_id, 'budget_sent', 'Nuevo presupuesto disponible para ' || _w,
      'Ya podéis consultarlo en la plataforma.', 'budget-sent-' || new.wedding_id || '-' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISS'));
  end if;
  return null;
end $function$;
CREATE TRIGGER budget_status_changed AFTER UPDATE ON public.budgets FOR EACH ROW EXECUTE FUNCTION public.budget_status_changed();

CREATE OR REPLACE FUNCTION public.budget_item_changed()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare _wid uuid; _w text;
begin
  if auth.uid() is null then return null; end if;
  _wid := case when tg_op = 'DELETE' then old.wedding_id else new.wedding_id end;
  if exists (select 1 from public.budgets where wedding_id = _wid and status <> 'borrador') then
    select name into _w from public.weddings where id = _wid;
    if _w is not null then
      perform public.notify_wedding_people(_wid, 'budget_updated', 'El presupuesto de ' || _w || ' ha sido actualizado',
        'Revisad los cambios en la plataforma.');
    end if;
  end if;
  return null;
end $function$;
CREATE TRIGGER budget_item_changed AFTER INSERT OR UPDATE OR DELETE ON public.budget_items FOR EACH ROW EXECUTE FUNCTION public.budget_item_changed();

-- Wedding status
CREATE OR REPLACE FUNCTION public.wedding_status_changed()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
begin
  if new.status is distinct from old.status then
    perform public.notify_wedding_people(new.id, 'wedding_status',
      new.name || ' ha pasado a: ' || case new.status
        when 'presupuesto_aceptado' then 'Presupuesto aceptado' when 'en_diseno' then 'En diseño'
        when 'disenos_aprobados' then 'Diseños aprobados' when 'en_produccion' then 'En producción'
        when 'entregado' then 'Entregado' else new.status end,
      null, 'wedding-status-' || new.id || '-' || new.status || '-' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISS'));
  end if;
  return null;
end $function$;
CREATE TRIGGER wedding_status_changed AFTER UPDATE ON public.weddings FOR EACH ROW EXECUTE FUNCTION public.wedding_status_changed();

-- Couples can read the budget once it has been sent
DROP POLICY "budgets read staff" ON public.budgets;
CREATE POLICY "budgets read" ON public.budgets FOR SELECT TO authenticated
  USING (public.is_wedding_staff(wedding_id) OR (status <> 'borrador' AND public.can_access_wedding(wedding_id)));

CREATE OR REPLACE FUNCTION public.budget_visible(_wedding_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  select public.is_wedding_staff(_wedding_id)
    or (public.can_access_wedding(_wedding_id)
        and exists (select 1 from public.budgets b where b.wedding_id = _wedding_id and b.status <> 'borrador'))
$function$;
REVOKE EXECUTE ON FUNCTION public.budget_visible(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.budget_visible(uuid) TO authenticated, service_role;
DROP POLICY "budget_items read staff" ON public.budget_items;
CREATE POLICY "budget_items read" ON public.budget_items FOR SELECT TO authenticated USING (public.budget_visible(wedding_id));

-- ===== 5. Appointments =====
CREATE TABLE public.appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wedding_id uuid REFERENCES public.weddings(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text,
  appointment_type text NOT NULL DEFAULT 'otro' CHECK (appointment_type IN ('visita_tecnica', 'degustacion', 'reunion_diseno', 'entrega', 'otro')),
  start_at timestamptz NOT NULL,
  end_at timestamptz NOT NULL,
  location text,
  attendees jsonb NOT NULL DEFAULT '[]',
  reminder_sent boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_at >= start_at)
);
CREATE INDEX appointments_start_idx ON public.appointments (start_at);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.appointments TO authenticated;
GRANT ALL ON public.appointments TO service_role;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "appointments read" ON public.appointments FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR (wedding_id IS NOT NULL AND public.can_access_wedding(wedding_id)));
CREATE POLICY "appointments admin insert" ON public.appointments FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "appointments admin update" ON public.appointments FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "appointments admin delete" ON public.appointments FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- ===== Daily reminders: seating lock and tomorrow's appointments =====
CREATE OR REPLACE FUNCTION public.generate_reminders()
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare r record; a record; _days integer; _today date := (now() at time zone 'Europe/Madrid')::date;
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
  for r in select id, name, wedding_date from public.weddings where wedding_date - _today between 0 and 5 loop
    perform public.notify_wedding_people(r.id, 'seating_locked', 'El seating de ' || r.name || ' se ha bloqueado',
      'Quedan 5 días o menos para la boda. Contactad con Momento280 para cualquier cambio.',
      'seating-locked-' || r.id || '-' || to_char(r.wedding_date, 'YYYYMMDD'));
  end loop;
  for r in select ap.id, ap.title, ap.start_at, ap.location, ap.attendees, ap.wedding_id
           from public.appointments ap
           where (ap.start_at at time zone 'Europe/Madrid')::date = _today + 1 loop
    for a in select (x->>'user_id')::uuid as uid from jsonb_array_elements(r.attendees) x
             where x->>'user_id' ~ '^[0-9a-f-]{36}$' loop
      perform public.notify_user(a.uid, 'appointment_reminder', 'Mañana: ' || r.title,
        to_char(r.start_at at time zone 'Europe/Madrid', 'HH24:MI') || coalesce(' · ' || nullif(r.location, ''), ''),
        case when r.wedding_id is null then null else 'wedding' end, r.wedding_id,
        'appt-' || r.id || '-' || to_char(r.start_at, 'YYYYMMDD') || '-' || a.uid);
    end loop;
  end loop;
end $function$;

-- ===== Live bell =====
DO $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  end if;
end $$;