-- Each shop's customers and bills. Run once in the Supabase SQL editor.
-- One row per customer. The database itself checks the owner, so one shop can never read another's rows.
begin;

create table public.customers (
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (char_length(id) between 1 and 40),
  doc jsonb not null check (jsonb_typeof(doc) = 'object' and (doc ->> 'id') is not distinct from id and octet_length(doc::text) < 1000000),
  version integer not null default 1, -- goes up with every change, so two phones cannot overwrite each other
  created_at timestamptz not null default now(),
  primary key (owner, id)
);

alter table public.customers enable row level security;

create policy "Owners see their customers" on public.customers
  for select to authenticated using ((select auth.uid()) = owner);
create policy "Owners add customers" on public.customers
  for insert to authenticated with check ((select auth.uid()) = owner);
create policy "Owners change their customers" on public.customers
  for update to authenticated using ((select auth.uid()) = owner) with check ((select auth.uid()) = owner);
create policy "Owners remove their customers" on public.customers
  for delete to authenticated using ((select auth.uid()) = owner);

-- Signed-in owners only, and only the columns the app writes. Visitors get nothing.
revoke all on public.customers from anon, authenticated;
grant select, delete on public.customers to authenticated;
grant insert (id, doc) on public.customers to authenticated;
grant update (doc, version) on public.customers to authenticated;

commit;
