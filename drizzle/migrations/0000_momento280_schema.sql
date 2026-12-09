create type public.app_role as enum ('admin', 'planner', 'cliente');

-- ============ TABLES ============
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  phone text,
  created_at timestamptz not null default now()
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  unique (user_id, role)
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  contact_name text not null,
  email text,
  phone text,
  source text not null default 'otro' check (source in ('whatsapp','email','instagram','web','otro')),
  created_at timestamptz not null default now(),
  wedding_date date,
  guests_estimate integer,
  message text,
  images text[] not null default '{}',
  status text not null default 'nuevo' check (status in ('nuevo','contactado','presupuesto_enviado','esperando_respuesta','aceptado','descartado')),
  discard_reason text,
  planner_id uuid references public.profiles(id) on delete set null,
  internal_notes text,
  last_contact_at timestamptz,
  next_followup_at timestamptz,
  status_changed_at timestamptz not null default now(),
  followup_email_sent_at timestamptz
);
create index leads_status_idx on public.leads (status);
create index leads_planner_idx on public.leads (planner_id);

create table public.lead_activities (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  type text not null check (type in ('llamada','email','whatsapp','reunion','nota')),
  description text not null,
  occurred_at timestamptz not null default now(),
  author_id uuid references public.profiles(id) on delete set null,
  author_name text
);
create index lead_activities_lead_idx on public.lead_activities (lead_id, occurred_at desc);

create table public.email_templates (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null,
  subject text not null,
  body text not null,
  updated_at timestamptz not null default now()
);

create table public.weddings (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  wedding_date date not null,
  guests integer,
  lead_id uuid references public.leads(id) on delete set null,
  planner_id uuid references public.profiles(id) on delete set null,
  status text not null default 'presupuesto_aceptado' check (status in ('presupuesto_aceptado','en_diseno','disenos_aprobados','en_produccion','entregado')),
  moodboard text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index weddings_planner_idx on public.weddings (planner_id);
create index weddings_lead_idx on public.weddings (lead_id);
create index weddings_status_idx on public.weddings (status);

create table public.wedding_clients (
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (wedding_id, user_id)
);
create index wedding_clients_user_idx on public.wedding_clients (user_id);

create table public.wedding_notes (
  wedding_id uuid primary key references public.weddings(id) on delete cascade,
  notes text not null default '',
  updated_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null default 'otros' check (category in ('welcome','seating_plan','minutas','meseros','otros')),
  base_price numeric(10,2) not null default 0,
  image_path text,
  description text,
  created_at timestamptz not null default now()
);

create table public.budgets (
  wedding_id uuid primary key references public.weddings(id) on delete cascade,
  status text not null default 'borrador' check (status in ('borrador','enviado','aceptado','pagado_75','pagado_100')),
  sent_at timestamptz,
  accepted_at timestamptz
);

create table public.budget_items (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  name text not null,
  description text,
  quantity integer not null default 1,
  unit_price numeric(10,2) not null default 0,
  created_at timestamptz not null default now()
);
create index budget_items_wedding_idx on public.budget_items (wedding_id);
create index budget_items_product_idx on public.budget_items (product_id);

create table public.designs (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  name text not null,
  image_path text,
  version integer not null default 1,
  status text not null default 'propuesta' check (status in ('propuesta','en_revision','cambios_solicitados','aprobado')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index designs_wedding_idx on public.designs (wedding_id);

create table public.design_comments (
  id uuid primary key default gen_random_uuid(),
  design_id uuid not null references public.designs(id) on delete cascade,
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  author_name text,
  author_role text,
  body text not null,
  created_at timestamptz not null default now()
);
create index design_comments_design_idx on public.design_comments (design_id, created_at);
create index design_comments_wedding_idx on public.design_comments (wedding_id);

create table public.seating_tables (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  name text not null,
  position integer not null default 0
);
create index seating_tables_wedding_idx on public.seating_tables (wedding_id);

create table public.guests (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  table_id uuid references public.seating_tables(id) on delete set null,
  full_name text not null,
  menu text not null default 'normal' check (menu in ('normal','vegetariano','vegano','celiaco','otro')),
  allergies text,
  notes text,
  created_at timestamptz not null default now()
);
create index guests_wedding_idx on public.guests (wedding_id);
create index guests_table_idx on public.guests (table_id);

create table public.seating_changes (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  user_id uuid,
  user_name text,
  description text not null,
  created_at timestamptz not null default now()
);
create index seating_changes_wedding_idx on public.seating_changes (wedding_id, created_at desc);

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null default 'otro' check (type in ('metacrilato','carpinteria','papeleria','imprenta','transporte','otro')),
  phone text,
  email text,
  created_at timestamptz not null default now()
);

create table public.wedding_suppliers (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  status text not null default 'pendiente' check (status in ('pendiente','pedido','recibido')),
  notes text,
  unique (wedding_id, supplier_id)
);
create index wedding_suppliers_supplier_idx on public.wedding_suppliers (supplier_id);

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  title text not null,
  due_date date not null,
  auto_key text,
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index milestones_wedding_idx on public.milestones (wedding_id, due_date);
create index milestones_due_idx on public.milestones (due_date);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  entity text,
  entity_id uuid,
  read_at timestamptz,
  dedupe_key text unique,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

-- ============ GRANTS ============
grant select, insert, update, delete on
  public.profiles, public.leads, public.lead_activities, public.email_templates, public.weddings,
  public.wedding_clients, public.wedding_notes, public.products, public.budgets, public.budget_items,
  public.designs, public.design_comments, public.seating_tables, public.guests, public.seating_changes,
  public.suppliers, public.wedding_suppliers, public.milestones, public.notifications
  to authenticated;
grant select on public.user_roles to authenticated;
grant all on
  public.profiles, public.user_roles, public.leads, public.lead_activities, public.email_templates, public.weddings,
  public.wedding_clients, public.wedding_notes, public.products, public.budgets, public.budget_items,
  public.designs, public.design_comments, public.seating_tables, public.guests, public.seating_changes,
  public.suppliers, public.wedding_suppliers, public.milestones, public.notifications
  to service_role;

-- ============ ACCESS FUNCTIONS ============
create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create or replace function public.can_access_wedding(_wedding_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(auth.uid(), 'admin')
    or exists (select 1 from public.weddings w where w.id = _wedding_id and w.planner_id = auth.uid())
    or exists (select 1 from public.wedding_clients c where c.wedding_id = _wedding_id and c.user_id = auth.uid())
$$;

create or replace function public.is_wedding_staff(_wedding_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(auth.uid(), 'admin')
    or exists (select 1 from public.weddings w where w.id = _wedding_id and w.planner_id = auth.uid())
$$;

create or replace function public.can_access_media(_name text)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if public.has_role(auth.uid(), 'admin') then return true; end if;
  if _name ~ '^weddings/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/' then
    return public.can_access_wedding(substring(_name from 10 for 36)::uuid);
  end if;
  return false;
end $$;

revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
revoke execute on function public.can_access_wedding(uuid) from public, anon;
revoke execute on function public.is_wedding_staff(uuid) from public, anon;
revoke execute on function public.can_access_media(text) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;
grant execute on function public.can_access_wedding(uuid) to authenticated, service_role;
grant execute on function public.is_wedding_staff(uuid) to authenticated, service_role;
grant execute on function public.can_access_media(text) to authenticated, service_role;

-- ============ RLS ============
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.leads enable row level security;
alter table public.lead_activities enable row level security;
alter table public.email_templates enable row level security;
alter table public.weddings enable row level security;
alter table public.wedding_clients enable row level security;
alter table public.wedding_notes enable row level security;
alter table public.products enable row level security;
alter table public.budgets enable row level security;
alter table public.budget_items enable row level security;
alter table public.designs enable row level security;
alter table public.design_comments enable row level security;
alter table public.seating_tables enable row level security;
alter table public.guests enable row level security;
alter table public.seating_changes enable row level security;
alter table public.suppliers enable row level security;
alter table public.wedding_suppliers enable row level security;
alter table public.milestones enable row level security;
alter table public.notifications enable row level security;

create policy "profiles read own or admin" on public.profiles for select to authenticated
  using (id = auth.uid() or public.has_role(auth.uid(), 'admin'));
create policy "profiles update own or admin" on public.profiles for update to authenticated
  using (id = auth.uid() or public.has_role(auth.uid(), 'admin'))
  with check (id = auth.uid() or public.has_role(auth.uid(), 'admin'));

create policy "roles read own or admin" on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

create policy "admin all leads" on public.leads for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "admin all lead_activities" on public.lead_activities for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "admin all email_templates" on public.email_templates for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "admin all products" on public.products for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "admin all suppliers" on public.suppliers for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "admin all wedding_suppliers" on public.wedding_suppliers for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "admin all wedding_notes" on public.wedding_notes for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

create policy "weddings read with access" on public.weddings for select to authenticated
  using (public.can_access_wedding(id));
create policy "weddings admin insert" on public.weddings for insert to authenticated
  with check (public.has_role(auth.uid(), 'admin'));
create policy "weddings admin update" on public.weddings for update to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "weddings admin delete" on public.weddings for delete to authenticated
  using (public.has_role(auth.uid(), 'admin'));

create policy "wedding_clients read" on public.wedding_clients for select to authenticated
  using (user_id = auth.uid() or public.is_wedding_staff(wedding_id));
create policy "wedding_clients admin insert" on public.wedding_clients for insert to authenticated
  with check (public.has_role(auth.uid(), 'admin'));
create policy "wedding_clients admin delete" on public.wedding_clients for delete to authenticated
  using (public.has_role(auth.uid(), 'admin'));

create policy "budgets read staff" on public.budgets for select to authenticated
  using (public.is_wedding_staff(wedding_id));
create policy "budgets admin insert" on public.budgets for insert to authenticated
  with check (public.has_role(auth.uid(), 'admin'));
create policy "budgets admin update" on public.budgets for update to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "budget_items read staff" on public.budget_items for select to authenticated
  using (public.is_wedding_staff(wedding_id));
create policy "budget_items admin insert" on public.budget_items for insert to authenticated
  with check (public.has_role(auth.uid(), 'admin'));
create policy "budget_items admin update" on public.budget_items for update to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "budget_items admin delete" on public.budget_items for delete to authenticated
  using (public.has_role(auth.uid(), 'admin'));

create policy "designs read with access" on public.designs for select to authenticated
  using (public.can_access_wedding(wedding_id));
create policy "designs admin insert" on public.designs for insert to authenticated
  with check (public.has_role(auth.uid(), 'admin'));
create policy "designs admin update" on public.designs for update to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "designs admin delete" on public.designs for delete to authenticated
  using (public.has_role(auth.uid(), 'admin'));

create policy "comments read with access" on public.design_comments for select to authenticated
  using (public.can_access_wedding(wedding_id));
create policy "comments insert own with access" on public.design_comments for insert to authenticated
  with check (author_id = auth.uid() and public.can_access_wedding(wedding_id));
create policy "comments admin delete" on public.design_comments for delete to authenticated
  using (public.has_role(auth.uid(), 'admin'));

create policy "tables read with access" on public.seating_tables for select to authenticated
  using (public.can_access_wedding(wedding_id));
create policy "tables staff insert" on public.seating_tables for insert to authenticated
  with check (public.is_wedding_staff(wedding_id));
create policy "tables staff update" on public.seating_tables for update to authenticated
  using (public.is_wedding_staff(wedding_id)) with check (public.is_wedding_staff(wedding_id));
create policy "tables staff delete" on public.seating_tables for delete to authenticated
  using (public.is_wedding_staff(wedding_id));

create policy "guests read with access" on public.guests for select to authenticated
  using (public.can_access_wedding(wedding_id));
create policy "guests staff insert" on public.guests for insert to authenticated
  with check (public.is_wedding_staff(wedding_id));
create policy "guests staff update" on public.guests for update to authenticated
  using (public.is_wedding_staff(wedding_id)) with check (public.is_wedding_staff(wedding_id));
create policy "guests staff delete" on public.guests for delete to authenticated
  using (public.is_wedding_staff(wedding_id));

create policy "seating_changes read staff" on public.seating_changes for select to authenticated
  using (public.is_wedding_staff(wedding_id));

create policy "milestones read with access" on public.milestones for select to authenticated
  using (public.can_access_wedding(wedding_id));
create policy "milestones admin insert" on public.milestones for insert to authenticated
  with check (public.has_role(auth.uid(), 'admin'));
create policy "milestones admin update" on public.milestones for update to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "milestones admin delete" on public.milestones for delete to authenticated
  using (public.has_role(auth.uid(), 'admin'));

create policy "notifications read own" on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy "notifications update own" on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "notifications delete own" on public.notifications for delete to authenticated
  using (user_id = auth.uid());

-- storage: private "media" bucket
create policy "media admin all" on storage.objects for all to authenticated
  using (bucket_id = 'media' and public.has_role(auth.uid(), 'admin'))
  with check (bucket_id = 'media' and public.has_role(auth.uid(), 'admin'));
create policy "media read with wedding access" on storage.objects for select to authenticated
  using (bucket_id = 'media' and public.can_access_media(name));

-- ============ NOTIFICATION HELPERS ============
create or replace function public.notify_user(_user uuid, _type text, _title text, _body text, _entity text, _entity_id uuid, _dedupe text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if _user is null or not exists (select 1 from public.profiles where id = _user) then return; end if;
  if _dedupe is null then
    if exists (select 1 from public.notifications n where n.user_id = _user and n.type = _type
               and n.entity_id is not distinct from _entity_id and n.read_at is null) then
      return;
    end if;
    insert into public.notifications (user_id, type, title, body, entity, entity_id)
    values (_user, _type, _title, _body, _entity, _entity_id);
  else
    insert into public.notifications (user_id, type, title, body, entity, entity_id, dedupe_key)
    values (_user, _type, _title, _body, _entity, _entity_id, _dedupe)
    on conflict (dedupe_key) do nothing;
  end if;
end $$;

create or replace function public.notify_admins(_type text, _title text, _body text, _entity text, _entity_id uuid, _dedupe text default null)
returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select user_id from public.user_roles where role = 'admin' loop
    perform public.notify_user(r.user_id, _type, _title, _body, _entity, _entity_id,
      case when _dedupe is null then null else _dedupe || '-' || r.user_id end);
  end loop;
end $$;

revoke execute on function public.notify_user(uuid, text, text, text, text, uuid, text) from public, anon, authenticated;
revoke execute on function public.notify_admins(text, text, text, text, uuid, text) from public, anon, authenticated;

-- ============ TRIGGERS ============
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.lead_before_update()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.status is distinct from old.status then new.status_changed_at := now(); end if;
  return new;
end $$;
create trigger lead_before_update before update on public.leads
  for each row execute function public.lead_before_update();

create or replace function public.lead_activity_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then new.author_id := auth.uid(); end if;
  if new.author_name is null and new.author_id is not null then
    select full_name into new.author_name from public.profiles where id = new.author_id;
  end if;
  return new;
end $$;
create trigger lead_activity_before_insert before insert on public.lead_activities
  for each row execute function public.lead_activity_before_insert();

create or replace function public.lead_activity_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.leads set last_contact_at = greatest(coalesce(last_contact_at, new.occurred_at), new.occurred_at)
  where id = new.lead_id;
  return null;
end $$;
create trigger lead_activity_after_insert after insert on public.lead_activities
  for each row execute function public.lead_activity_after_insert();

create or replace function public.wedding_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.milestones (wedding_id, title, due_date, auto_key) values
    (new.id, 'Recibir listado de invitados', new.wedding_date - 15, 'guest_list'),
    (new.id, 'Artes finales listos', new.wedding_date - 7, 'final_art'),
    (new.id, 'Entrega de material', new.wedding_date - 2, 'delivery');
  insert into public.budgets (wedding_id) values (new.id) on conflict do nothing;
  insert into public.wedding_notes (wedding_id) values (new.id) on conflict do nothing;
  return null;
end $$;
create trigger wedding_after_insert after insert on public.weddings
  for each row execute function public.wedding_after_insert();

create or replace function public.wedding_date_changed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.wedding_date is distinct from old.wedding_date then
    update public.milestones set due_date = new.wedding_date - case auto_key
      when 'guest_list' then 15 when 'final_art' then 7 else 2 end
    where wedding_id = new.id and auto_key is not null;
  end if;
  return null;
end $$;
create trigger wedding_date_changed after update on public.weddings
  for each row execute function public.wedding_date_changed();

create or replace function public.design_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  select coalesce(max(version), 0) + 1 into new.version
  from public.designs where wedding_id = new.wedding_id and lower(name) = lower(new.name);
  if auth.uid() is not null then new.created_by := auth.uid(); end if;
  return new;
end $$;
create trigger design_before_insert before insert on public.designs
  for each row execute function public.design_before_insert();

create or replace function public.design_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare w record; r record;
begin
  if auth.uid() is null then return null; end if;
  select id, name, planner_id into w from public.weddings where id = new.wedding_id;
  perform public.notify_user(w.planner_id, 'design_new', 'Nuevo diseño disponible',
    new.name || ' v' || new.version || ' · ' || w.name, 'wedding', w.id, 'design-' || new.id || '-' || w.planner_id);
  for r in select user_id from public.wedding_clients where wedding_id = new.wedding_id loop
    perform public.notify_user(r.user_id, 'design_new', 'Nuevo diseño disponible',
      new.name || ' v' || new.version || ' · ' || w.name, 'wedding', w.id, 'design-' || new.id || '-' || r.user_id);
  end loop;
  return null;
end $$;
create trigger design_after_insert after insert on public.designs
  for each row execute function public.design_after_insert();

create or replace function public.comment_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  select wedding_id into new.wedding_id from public.designs where id = new.design_id;
  if auth.uid() is not null then
    new.author_id := auth.uid();
    select full_name into new.author_name from public.profiles where id = auth.uid();
    select role::text into new.author_role from public.user_roles where user_id = auth.uid() limit 1;
  end if;
  return new;
end $$;
create trigger comment_before_insert before insert on public.design_comments
  for each row execute function public.comment_before_insert();

create or replace function public.comment_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare _w text; _d text;
begin
  if auth.uid() is null or public.has_role(auth.uid(), 'admin') then return null; end if;
  select name into _w from public.weddings where id = new.wedding_id;
  select name || ' v' || version into _d from public.designs where id = new.design_id;
  perform public.notify_admins('design_comment', 'Nuevo comentario en un diseño',
    coalesce(new.author_name, 'Alguien') || ' comentó en ' || _d || ' · ' || _w, 'wedding', new.wedding_id, null);
  return null;
end $$;
create trigger comment_after_insert after insert on public.design_comments
  for each row execute function public.comment_after_insert();

create or replace function public.set_design_status(_design_id uuid, _status text)
returns void language plpgsql security definer set search_path = public as $$
declare d record; _w text; _who text; _admin boolean;
begin
  select * into d from public.designs where id = _design_id;
  if not found or not public.can_access_wedding(d.wedding_id) then
    raise exception 'No tienes acceso a este diseño';
  end if;
  _admin := public.has_role(auth.uid(), 'admin');
  if _status not in ('propuesta','en_revision','cambios_solicitados','aprobado') then
    raise exception 'Estado no válido';
  end if;
  if not _admin and _status not in ('aprobado','cambios_solicitados') then
    raise exception 'Solo puedes aprobar o pedir cambios';
  end if;
  update public.designs set status = _status where id = _design_id;
  if not _admin then
    select name into _w from public.weddings where id = d.wedding_id;
    select full_name into _who from public.profiles where id = auth.uid();
    perform public.notify_admins('design_status',
      case when _status = 'aprobado' then 'Diseño aprobado' else 'Cambios solicitados en un diseño' end,
      coalesce(_who, 'Alguien') || ' · ' || d.name || ' v' || d.version || ' · ' || _w, 'wedding', d.wedding_id,
      'design-status-' || d.id || '-' || _status || '-' || to_char(now(), 'YYYYMMDDHH24MISS'));
  end if;
end $$;
revoke execute on function public.set_design_status(uuid, text) from public, anon;
grant execute on function public.set_design_status(uuid, text) to authenticated;

create or replace function public.log_seating(_wedding uuid, _desc text)
returns void language plpgsql security definer set search_path = public as $$
declare _uid uuid := auth.uid(); _name text; _w text;
begin
  if _uid is null or not exists (select 1 from public.weddings where id = _wedding) then return; end if;
  select full_name into _name from public.profiles where id = _uid;
  insert into public.seating_changes (wedding_id, user_id, user_name, description)
  values (_wedding, _uid, coalesce(nullif(_name, ''), 'Usuario'), _desc);
  if public.has_role(_uid, 'planner') then
    select name into _w from public.weddings where id = _wedding;
    perform public.notify_admins('seating_change', 'Cambios en el seating',
      coalesce(_name, 'La planner') || ' modificó el seating de ' || _w, 'wedding', _wedding, null);
  end if;
end $$;
revoke execute on function public.log_seating(uuid, text) from public, anon, authenticated;

create or replace function public.guest_changed()
returns trigger language plpgsql security definer set search_path = public as $$
declare _from text; _to text;
begin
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
    if new.menu is distinct from old.menu then
      perform public.log_seating(new.wedding_id, 'Cambió el menú de ' || new.full_name || ': ' || old.menu || ' → ' || new.menu);
    end if;
    if new.full_name is distinct from old.full_name then
      perform public.log_seating(new.wedding_id, 'Renombró a ' || old.full_name || ' como ' || new.full_name);
    end if;
    if coalesce(new.allergies, '') is distinct from coalesce(old.allergies, '') then
      perform public.log_seating(new.wedding_id, 'Actualizó las alergias de ' || new.full_name || ': ' || coalesce(nullif(new.allergies, ''), 'ninguna'));
    end if;
    if coalesce(new.notes, '') is distinct from coalesce(old.notes, '') then
      perform public.log_seating(new.wedding_id, 'Actualizó las notas de ' || new.full_name);
    end if;
  end if;
  return null;
end $$;
create trigger guest_changed after insert or update or delete on public.guests
  for each row execute function public.guest_changed();

create or replace function public.seating_table_changed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.log_seating(new.wedding_id, 'Creó la mesa ' || new.name);
  elsif tg_op = 'DELETE' then
    perform public.log_seating(old.wedding_id, 'Eliminó la mesa ' || old.name);
  elsif new.name is distinct from old.name then
    perform public.log_seating(new.wedding_id, 'Renombró la mesa ' || old.name || ' como ' || new.name);
  end if;
  return null;
end $$;
create trigger seating_table_changed after insert or update or delete on public.seating_tables
  for each row execute function public.seating_table_changed();

-- ============ DAILY REMINDERS ============
create or replace function public.generate_reminders()
returns void language plpgsql security definer set search_path = public as $$
declare r record; _days integer;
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
    if r.status = 'esperando_respuesta' and r.status_changed_at <= now() - interval '7 days'
       and r.followup_email_sent_at is null then
      perform public.notify_admins('lead_email_due', 'Email de recordatorio pendiente',
        r.contact_name || ' lleva 7 días esperando respuesta: toca enviarle el email de recordatorio', 'lead', r.id,
        'lead-email-' || r.id || '-' || to_char(r.status_changed_at, 'YYYYMMDD'));
    end if;
  end loop;
  for r in select m.id, m.title, m.due_date, w.id as wedding_id, w.name
           from public.milestones m join public.weddings w on w.id = m.wedding_id
           where not m.done and m.due_date between current_date and current_date + 3 loop
    perform public.notify_admins('deadline', 'Fecha límite cercana',
      r.title || ' · ' || r.name || ' (' || to_char(r.due_date, 'DD/MM') || ')', 'wedding', r.wedding_id,
      'ms-' || r.id || '-' || to_char(r.due_date, 'YYYYMMDD'));
  end loop;
end $$;
revoke execute on function public.generate_reminders() from public, anon, authenticated;

-- ============ SEED (reference data) ============
insert into public.email_templates (key, name, subject, body) values
  ('primer_contacto', 'Primer contacto', 'Gracias por escribirnos, [nombre]',
   E'Hola [nombre],\n\nMuchas gracias por contarnos sobre vuestra boda del [fecha_boda]. Nos encantaría ayudaros con la cartelería y el diseño de vuestro gran día.\n\n¿Os va bien que hablemos esta semana para conocer mejor vuestra idea?\n\nUn abrazo,\nel equipo de Momento280'),
  ('recordatorio', 'Recordatorio de propuesta', '¿Habéis podido revisar nuestra propuesta?',
   E'Hola [nombre],\n\nQueríamos saber si habéis tenido tiempo de revisar nuestra propuesta. Estamos a vuestra disposición para cualquier duda.\n\nUn abrazo,\nel equipo de Momento280');

insert into public.products (name, category, base_price, description) values
  ('Welcome de metacrilato', 'welcome', 180, 'Cartel de bienvenida en metacrilato transparente con vinilo o impresión directa. 60×90 cm.'),
  ('Welcome en espejo', 'welcome', 240, 'Cartel de bienvenida sobre espejo con caligrafía a mano.'),
  ('Seating plan madera', 'seating_plan', 320, 'Seating plan sobre tablero de madera natural con tarjetas por mesa.'),
  ('Minutas papel vegetal', 'minutas', 3.5, 'Minuta individual impresa en papel vegetal con nombre del invitado.'),
  ('Meseros de metacrilato', 'meseros', 14, 'Número o nombre de mesa en metacrilato con peana de madera.'),
  ('Cartel de barra libre', 'otros', 65, 'Cartel A3 para la barra con la carta de cócteles.');

insert into public.suppliers (name, type, phone, email) values
  ('Metacrilatos Levante', 'metacrilato', '961 234 567', 'pedidos@metacrilatoslevante.es'),
  ('Carpintería Olmo', 'carpinteria', '962 345 678', 'hola@carpinteriaolmo.es'),
  ('Papelería Fina Atelier', 'papeleria', '963 456 789', 'atelier@papeleriafina.es'),
  ('Imprenta Gráficas Sol', 'imprenta', '964 567 890', 'info@graficassol.es'),
  ('Transportes Rápido', 'transporte', '965 678 901', 'rutas@transportesrapido.es');