ALTER TABLE public.weddings DROP CONSTRAINT weddings_status_check;
ALTER TABLE public.weddings ADD CONSTRAINT weddings_status_check CHECK (status = ANY (ARRAY['presupuesto_solicitado','presupuesto_aceptado','en_diseno','disenos_aprobados','en_produccion','montaje','entregado','cancelada']));

CREATE OR REPLACE FUNCTION public.wedding_status_changed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.status is distinct from old.status then
    perform public.notify_wedding_people(new.id, 'wedding_status',
      new.name || ' ha pasado a: ' || case new.status
        when 'presupuesto_solicitado' then 'Presupuesto solicitado'
        when 'presupuesto_aceptado' then 'Presupuesto aceptado' when 'en_diseno' then 'En diseño'
        when 'disenos_aprobados' then 'Diseños aprobados' when 'en_produccion' then 'En producción'
        when 'montaje' then 'Montaje' when 'entregado' then 'Entregado'
        when 'cancelada' then 'Cancelada' else new.status end,
      null, 'wedding-status-' || new.id || '-' || new.status || '-' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISS'));
  end if;
  return null;
end $function$;