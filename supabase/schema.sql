-- ════════════════════════════════════════════════════════════════
--  RIVAK — Supabase schema
--  Run once in Supabase → SQL Editor → New query → paste → Run.
--  Safe to re-run.
-- ════════════════════════════════════════════════════════════════

-- ── 1. Admins: only users listed here can change anything ──────────
create table if not exists public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;

drop policy if exists "admins read own row" on public.admins;
create policy "admins read own row" on public.admins
  for select to authenticated using (user_id = auth.uid());
-- No insert/update/delete policies: admins can only be added from the SQL editor.

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ── 2. Products ─────────────────────────────────────────────────────
create table if not exists public.products (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  price       numeric(10,2) not null check (price >= 0),
  mrp         numeric(10,2) check (mrp is null or mrp >= 0),
  category    text not null check (category in ('ladies', 'girls', 'boys', 'kids')),
  type        text not null default '' check (char_length(type) <= 40),
  sizes       text[] not null default '{}',
  colors      text[] not null default '{}',
  images      jsonb not null default '[]'::jsonb check (jsonb_typeof(images) = 'array' and jsonb_array_length(images) <= 20),
  in_stock    boolean not null default true,
  featured    boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists products_category_idx on public.products (category);
create index if not exists products_created_idx on public.products (created_at desc);

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists products_touch on public.products;
create trigger products_touch before update on public.products
  for each row execute function public.touch_updated_at();

alter table public.products enable row level security;

drop policy if exists "anyone can view products" on public.products;
create policy "anyone can view products" on public.products
  for select to anon, authenticated using (true);

drop policy if exists "admins insert products" on public.products;
create policy "admins insert products" on public.products
  for insert to authenticated with check (public.is_admin());

drop policy if exists "admins update products" on public.products;
create policy "admins update products" on public.products
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins delete products" on public.products;
create policy "admins delete products" on public.products
  for delete to authenticated using (public.is_admin());

-- ── 3. Photo storage bucket (public read, admin-only write) ─────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('products', 'products', true, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "admins upload product images" on storage.objects;
create policy "admins upload product images" on storage.objects
  for insert to authenticated with check (bucket_id = 'products' and public.is_admin());

drop policy if exists "admins update product images" on storage.objects;
create policy "admins update product images" on storage.objects
  for update to authenticated using (bucket_id = 'products' and public.is_admin());

drop policy if exists "admins delete product images" on storage.objects;
create policy "admins delete product images" on storage.objects
  for delete to authenticated using (bucket_id = 'products' and public.is_admin());

-- Admins need SELECT on storage.objects to delete files; the public
-- bucket already serves images to everyone through its public URL.
drop policy if exists "admins list product images" on storage.objects;
create policy "admins list product images" on storage.objects
  for select to authenticated using (bucket_id = 'products' and public.is_admin());

-- ── 4. Make yourself an admin ───────────────────────────────────────
-- First create your user: Authentication → Users → Add user → (email + strong password, "Auto confirm").
-- Then run this, with your email:
--
--   insert into public.admins (user_id)
--   select id from auth.users where email = 'you@example.com';
