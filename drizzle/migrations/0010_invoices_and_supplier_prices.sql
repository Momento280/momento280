
-- Studio's own billing details (one row)
create table public.studio_settings (
  id boolean primary key default true check (id),
  legal_name text not null default 'Momento280',
  nif text,
  address text,
  email text,
  phone text,
  iban text,
  updated_at timestamptz not null default now()
);
alter table public.studio_settings enable row level security;
create policy "studio settings read" on public.studio_settings for select to authenticated using (true);
create policy "studio settings admin update" on public.studio_settings for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin'))) with check ((select public.has_role((select auth.uid()), 'admin')));
insert into public.studio_settings (id, legal_name, email, phone) values (true, 'Momento280', 'hola@momento280.com', '+34 687 816 844');

-- Billing details the planner or couple type in for their wedding
create table public.wedding_billing (
  wedding_id uuid primary key references public.weddings(id) on delete cascade,
  client_name text not null default '',
  client_nif text not null default '',
  client_address text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.wedding_billing enable row level security;
create policy "wedding billing read" on public.wedding_billing for select to authenticated using (public.can_access_wedding(wedding_id));
create policy "wedding billing insert" on public.wedding_billing for insert to authenticated with check (public.can_access_wedding(wedding_id));
create policy "wedding billing update" on public.wedding_billing for update to authenticated using (public.can_access_wedding(wedding_id)) with check (public.can_access_wedding(wedding_id));

-- Invoice numbering per year, only touched by the invoice trigger
create table public.invoice_counters (
  year integer primary key,
  last_number integer not null default 0
);
alter table public.invoice_counters enable row level security;

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  budget_id uuid not null references public.budgets(wedding_id) on delete cascade,
  invoice_number text unique,
  client_name text not null,
  client_nif text not null default '',
  client_address text not null default '',
  issued_at date not null default current_date,
  due_at date,
  status text not null default 'borrador' check (status in ('borrador','emitida','pagada','vencida')),
  notes text,
  iva_included boolean not null default true,
  created_at timestamptz not null default now()
);
create index invoices_budget_id_idx on public.invoices (budget_id, created_at desc);

create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  name text not null,
  description text,
  category text,
  quantity numeric not null default 1,
  unit_price numeric not null default 0,
  position integer not null default 0
);
create index invoice_items_invoice_id_idx on public.invoice_items (invoice_id, position);

alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;

create or replace function public.invoice_visible(_invoice_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.invoices i where i.id = _invoice_id
      and (public.has_role(auth.uid(), 'admin') or (i.status <> 'borrador' and public.can_access_wedding(i.budget_id)))
  )
$$;
revoke execute on function public.invoice_visible(uuid) from public, anon;
grant execute on function public.invoice_visible(uuid) to authenticated, service_role;

create policy "invoices read" on public.invoices for select to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')) or (status <> 'borrador' and public.can_access_wedding(budget_id)));
create policy "invoices admin update" on public.invoices for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin'))) with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "invoices admin delete drafts" on public.invoices for delete to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')) and status = 'borrador');

create policy "invoice items read" on public.invoice_items for select to authenticated using (public.invoice_visible(invoice_id));
create policy "invoice items admin update" on public.invoice_items for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin'))) with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "invoice items admin delete" on public.invoice_items for delete to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));

-- Number on issue, lock once issued, tell planner and couple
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
  if new.status <> 'borrador' and new.invoice_number is null then
    _year := extract(year from new.issued_at)::integer;
    insert into public.invoice_counters (year, last_number) values (_year, 1)
      on conflict (year) do update set last_number = public.invoice_counters.last_number + 1
      returning last_number into _n;
    new.invoice_number := 'F-' || lpad((_year % 100)::text, 2, '0') || lpad(_n::text, 4, '0');
  end if;
  if tg_op = 'INSERT' then new.invoice_number := case when new.status = 'borrador' then null else new.invoice_number end; end if;
  return new;
end $$;
create trigger invoice_before_write before insert or update on public.invoices for each row execute function public.invoice_before_write();

create or replace function public.invoice_after_update()
returns trigger language plpgsql security definer set search_path = public as $$
declare _w text;
begin
  if old.status = 'borrador' and new.status <> 'borrador' then
    select name into _w from public.weddings where id = new.budget_id;
    perform public.notify_wedding_people(new.budget_id, 'invoice_issued', 'Nueva factura ' || new.invoice_number || ' para ' || _w,
      'Ya podéis consultarla y descargarla en la plataforma.', 'invoice-' || new.id);
  end if;
  return null;
end $$;
create trigger invoice_after_update after update on public.invoices for each row execute function public.invoice_after_update();

create or replace function public.invoice_item_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare _status text;
begin
  select status into _status from public.invoices where id = coalesce(new.invoice_id, old.invoice_id);
  if _status is not null and _status <> 'borrador' then raise exception 'Una factura emitida no se puede modificar'; end if;
  return coalesce(new, old);
end $$;
create trigger invoice_item_guard before insert or update or delete on public.invoice_items for each row execute function public.invoice_item_guard();

-- Generate an invoice draft from an accepted budget
create or replace function public.create_invoice(_wedding_id uuid, _client_name text, _client_nif text, _client_address text,
  _issued_at date, _due_at date, _iva_included boolean, _notes text)
returns uuid language plpgsql security definer set search_path = public as $$
declare _id uuid; _status text;
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'Solo el equipo puede generar facturas'; end if;
  select status into _status from public.budgets where wedding_id = _wedding_id;
  if _status is null or _status not in ('aceptado','pagado_75','pagado_100') then raise exception 'El presupuesto no está aceptado'; end if;
  if coalesce(trim(_client_name), '') = '' then raise exception 'Falta el nombre del cliente'; end if;
  insert into public.invoices (budget_id, client_name, client_nif, client_address, issued_at, due_at, iva_included, notes)
    values (_wedding_id, trim(_client_name), coalesce(trim(_client_nif), ''), coalesce(trim(_client_address), ''),
            coalesce(_issued_at, current_date), _due_at, coalesce(_iva_included, true), nullif(trim(coalesce(_notes, '')), ''))
    returning id into _id;
  insert into public.invoice_items (invoice_id, name, description, category, quantity, unit_price, position)
    select _id, b.name, b.description, coalesce(b.category, 'otros'), b.quantity, b.unit_price,
           row_number() over (order by b.position, b.created_at)
    from public.budget_items b where b.wedding_id = _wedding_id and not b.rejected;
  return _id;
end $$;
revoke execute on function public.create_invoice(uuid, text, text, text, date, date, boolean, text) from public, anon;
grant execute on function public.create_invoice(uuid, text, text, text, date, date, boolean, text) to authenticated, service_role;

-- Reference prices per supplier and product
create table public.supplier_prices (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  product_name text not null,
  description text,
  unit_price numeric not null default 0 check (unit_price >= 0),
  unit_label text not null default 'unidades',
  category text not null default 'otros' check (category in ('welcome','seating_plan','minutas','meseros','senalizacion','otros')),
  valid_from date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index supplier_prices_supplier_id_idx on public.supplier_prices (supplier_id);
alter table public.supplier_prices enable row level security;
create policy "Admins manage supplier prices" on public.supplier_prices for all to authenticated
  using ((select public.has_role((select auth.uid()), 'admin'))) with check ((select public.has_role((select auth.uid()), 'admin')));
