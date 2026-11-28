-- Two-step verification (authenticator app) enforced by the database.
-- A user who turned it on gets only an "aal1" session from the password / Google sign-in; until the
-- 6-digit code is entered (session becomes "aal2") every app table refuses reads and writes.
-- Users without two-step verification are not affected. Run once in the SQL Editor. Safe to re-run.

create or replace function public.mfa_ok()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified');
$$;
revoke all on function public.mfa_ok() from public, anon;
grant execute on function public.mfa_ok() to authenticated;

-- Restrictive policy on every app table (combined with AND to the existing policies).
-- app_config stays readable: the app checks it for forced updates before the code screen.
do $$
declare t record;
begin
  for t in
    select c.relname
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relname <> 'app_config'
  loop
    execute format('drop policy if exists mfa_required on public.%I', t.relname);
    execute format(
      'create policy mfa_required on public.%I as restrictive for all to authenticated using ((select public.mfa_ok())) with check ((select public.mfa_ok()))',
      t.relname
    );
  end loop;
end $$;

-- Private files (chat media, verification, moderation evidence) follow the same rule.
drop policy if exists mfa_required on storage.objects;
create policy mfa_required on storage.objects as restrictive for all to authenticated
  using ((select public.mfa_ok())) with check ((select public.mfa_ok()));
