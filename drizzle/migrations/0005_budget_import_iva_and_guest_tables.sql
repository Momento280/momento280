ALTER TABLE public.budgets
  ADD COLUMN iva_included boolean NOT NULL DEFAULT false,
  ADD COLUMN source_file_path text,
  ADD COLUMN source_file_name text;

ALTER TABLE public.budget_items ADD COLUMN category text;
ALTER TABLE public.budget_items ADD CONSTRAINT budget_items_category_check
  CHECK (category IS NULL OR category = ANY (ARRAY['welcome','seating_plan','minutas','meseros','senalizacion','otros']));

ALTER TABLE public.products DROP CONSTRAINT products_category_check;
ALTER TABLE public.products ADD CONSTRAINT products_category_check
  CHECK (category = ANY (ARRAY['welcome','seating_plan','minutas','meseros','senalizacion','otros']));

CREATE OR REPLACE FUNCTION public.budget_item_changed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
declare _wid uuid; _w text;
begin
  if auth.uid() is null then return null; end if;
  if coalesce(current_setting('app.bulk_import', true), 'off') = 'on' then return null; end if;
  _wid := case when tg_op = 'DELETE' then old.wedding_id else new.wedding_id end;
  if exists (select 1 from public.budgets where wedding_id = _wid and status <> 'borrador') then
    select name into _w from public.weddings where id = _wid;
    if _w is not null then
      perform public.notify_wedding_people(_wid, 'budget_updated', 'El presupuesto de ' || _w || ' ha sido actualizado',
        'Revisad los cambios en la plataforma.');
    end if;
  end if;
  return null;
end $$;

CREATE OR REPLACE FUNCTION public.import_budget_items(_wedding_id uuid, _rows jsonb, _replace boolean, _file_path text DEFAULT NULL, _file_name text DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
declare r jsonb; _n integer := 0; _name text; _cat text; _w text;
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin') then
    raise exception 'Solo el equipo puede importar presupuestos';
  end if;
  if jsonb_typeof(_rows) <> 'array' or jsonb_array_length(_rows) > 500 then
    raise exception 'Presupuesto no válido';
  end if;
  select name into _w from public.weddings where id = _wedding_id;
  if _w is null then raise exception 'Boda no encontrada'; end if;
  insert into public.budgets (wedding_id) values (_wedding_id) on conflict (wedding_id) do nothing;
  perform set_config('app.bulk_import', 'on', true);
  if _replace then
    delete from public.budget_items where wedding_id = _wedding_id;
  end if;
  for r in select * from jsonb_array_elements(_rows) loop
    _name := left(btrim(coalesce(r->>'name', '')), 300);
    if _name = '' then continue; end if;
    _cat := r->>'category';
    if _cat is null or _cat <> all (array['welcome','seating_plan','minutas','meseros','senalizacion','otros']) then _cat := 'otros'; end if;
    insert into public.budget_items (wedding_id, name, category, quantity, unit_price)
    values (_wedding_id, _name, _cat,
      greatest(1, least(100000, coalesce((r->>'quantity')::numeric, 1)))::integer,
      greatest(0, least(10000000, coalesce((r->>'unit_price')::numeric, 0))));
    _n := _n + 1;
  end loop;
  perform set_config('app.bulk_import', 'off', true);
  if _file_path is not null and _file_path like 'weddings/' || _wedding_id || '/budget/%' then
    update public.budgets set source_file_path = _file_path, source_file_name = left(coalesce(_file_name, ''), 200) where wedding_id = _wedding_id;
  end if;
  if (_n > 0 or _replace) and exists (select 1 from public.budgets where wedding_id = _wedding_id and status <> 'borrador') then
    perform public.notify_wedding_people(_wedding_id, 'budget_updated', 'El presupuesto de ' || _w || ' ha sido actualizado',
      'Revisad los cambios en la plataforma.');
  end if;
  return _n;
end $$;

REVOKE EXECUTE ON FUNCTION public.import_budget_items(uuid, jsonb, boolean, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.import_budget_items(uuid, jsonb, boolean, text, text) TO authenticated, service_role;

DROP FUNCTION public.delete_all_guests(uuid);
CREATE FUNCTION public.delete_all_guests(_wedding_id uuid, _remove_tables boolean DEFAULT false)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
declare _n integer; _t integer := 0;
begin
  if auth.uid() is null or not public.can_edit_seating(_wedding_id) then
    raise exception 'No puedes modificar el seating de esta boda';
  end if;
  perform set_config('app.bulk_import', 'on', true);
  delete from public.guests where wedding_id = _wedding_id;
  get diagnostics _n = row_count;
  if _remove_tables then
    delete from public.seating_tables where wedding_id = _wedding_id;
    get diagnostics _t = row_count;
  end if;
  perform set_config('app.bulk_import', 'off', true);
  if _n > 0 or _t > 0 then
    perform public.log_seating(_wedding_id, 'Eliminó todos los invitados (' || _n || ')' || case when _t > 0 then ' y las mesas (' || _t || ')' else '' end);
  end if;
  return _n;
end $$;

REVOKE EXECUTE ON FUNCTION public.delete_all_guests(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_all_guests(uuid, boolean) TO authenticated, service_role;