
create or replace function public.invoice_before_write()
returns trigger language plpgsql security definer set search_path = public as $$
declare _year integer; _n integer;
begin
  if tg_op = 'UPDATE' and old.status <> 'borrador' then
    if new.status = 'borrador' then raise exception 'Una factura emitida no puede volver a borrador'; end if;
    if new.client_name is distinct from old.client_name or new.client_nif is distinct from old.client_nif
       or new.client_address is distinct from old.client_address or new.issued_at is distinct from old.issued_at
       or new.iva_included is distinct from old.iva_included or new.budget_id is distinct from old.budget_id
       or new.invoice_number is distinct from old.invoice_number then
      raise exception 'Una factura emitida no se puede modificar';
    end if;
  end if;
  if tg_op = 'INSERT' then new.invoice_number := null; end if;
  if new.status <> 'borrador' and new.invoice_number is null then
    _year := extract(year from new.issued_at)::integer;
    insert into public.invoice_counters (year, last_number) values (_year, 1)
      on conflict (year) do update set last_number = public.invoice_counters.last_number + 1
      returning last_number into _n;
    new.invoice_number := 'F' || lpad((_year % 100)::text, 2, '0') || lpad(_n::text, 4, '0');
  end if;
  return new;
end $$;
