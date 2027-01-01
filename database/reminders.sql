-- Who asked for the morning email. Run once in the Supabase SQL editor, after customers.sql.
-- A row means yes. Turning the email off deletes the row.
begin;

create table public.reminders (
  owner uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  stop uuid not null unique default gen_random_uuid(), -- the secret in the email's stop link
  sent_on date, -- the last day an email went out, so nobody gets two
  created_at timestamptz not null default now()
);

alter table public.reminders enable row level security;

create policy "Owners see their reminder" on public.reminders
  for select to authenticated using ((select auth.uid()) = owner);
create policy "Owners ask for a reminder" on public.reminders
  for insert to authenticated with check ((select auth.uid()) = owner);
create policy "Owners stop their reminder" on public.reminders
  for delete to authenticated using ((select auth.uid()) = owner);

revoke all on public.reminders from anon, authenticated;
grant select (owner), insert (owner), delete on public.reminders to authenticated;

-- The daily job reads the bills of shops that asked, and marks who was written to.
grant select, delete on public.reminders to service_role;
grant update (sent_on) on public.reminders to service_role;
grant select on public.customers to service_role;

commit;
