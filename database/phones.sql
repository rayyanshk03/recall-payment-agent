-- Phones that asked for the morning notification. Run once in the Supabase SQL editor, after customers.sql.
-- One row for each phone. Turning it off on a phone deletes that phone's row.
begin;

create table public.phones (
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null check (endpoint like 'https://%' and char_length(endpoint) < 1000), -- the phone's address at Google, Apple or Mozilla
  p256dh text not null check (char_length(p256dh) < 200), -- these two lock the message, so only this phone can read it
  auth text not null check (char_length(auth) < 100),
  sent_on date, -- the last day one went out, so nobody gets two
  created_at timestamptz not null default now(),
  primary key (owner, endpoint)
);

alter table public.phones enable row level security;

create policy "Owners see their phones" on public.phones
  for select to authenticated using ((select auth.uid()) = owner);
create policy "Owners add a phone" on public.phones
  for insert to authenticated with check ((select auth.uid()) = owner);
create policy "Owners remove a phone" on public.phones
  for delete to authenticated using ((select auth.uid()) = owner);

revoke all on public.phones from anon, authenticated;
grant select (owner, endpoint), insert (endpoint, p256dh, auth), delete on public.phones to authenticated;

grant select, delete on public.phones to service_role;
grant update (sent_on) on public.phones to service_role;

commit;
