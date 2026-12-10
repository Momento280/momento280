CREATE OR REPLACE FUNCTION public.delete_wedding(_wedding_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin') then
    raise exception 'Solo el equipo puede eliminar bodas';
  end if;
  perform set_config('app.bulk_import', 'on', true);
  delete from public.appointments where wedding_id = _wedding_id;
  delete from public.weddings where id = _wedding_id;
  delete from public.notifications where entity = 'wedding' and entity_id = _wedding_id;
  perform set_config('app.bulk_import', 'off', true);
end $$;

CREATE OR REPLACE FUNCTION public.delete_all_guests(_wedding_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
declare _n integer;
begin
  if auth.uid() is null or not public.can_edit_seating(_wedding_id) then
    raise exception 'No puedes modificar el seating de esta boda';
  end if;
  perform set_config('app.bulk_import', 'on', true);
  delete from public.guests where wedding_id = _wedding_id;
  get diagnostics _n = row_count;
  perform set_config('app.bulk_import', 'off', true);
  if _n > 0 then
    perform public.log_seating(_wedding_id, 'Eliminó todos los invitados (' || _n || ')');
  end if;
  return _n;
end $$;

REVOKE EXECUTE ON FUNCTION public.delete_wedding(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.delete_all_guests(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_wedding(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.delete_all_guests(uuid) TO authenticated, service_role;