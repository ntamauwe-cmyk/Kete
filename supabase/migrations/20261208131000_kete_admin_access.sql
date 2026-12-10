create schema if not exists kete_private;
revoke all on schema kete_private from public, anon, authenticated;

create table kete_private.pending_admins (
  email text primary key check (email = lower(btrim(email))),
  requested_at timestamptz not null default now()
);

create table public.kete_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now()
);

alter table public.kete_admins enable row level security;
revoke all on public.kete_admins from public, anon, authenticated;
grant select on public.kete_admins to authenticated;

create policy "Read own admin membership"
  on public.kete_admins for select to authenticated
  using ((select auth.uid()) = user_id);

create function kete_private.grant_admin_on_email_confirmation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from kete_private.pending_admins where email = lower(new.email);
  if found then
    insert into public.kete_admins (user_id) values (new.id)
    on conflict (user_id) do nothing;
  end if;
  return new;
end;
$$;

revoke all on function kete_private.grant_admin_on_email_confirmation() from public, anon, authenticated;

create trigger kete_confirm_initial_admin_email
after update of email_confirmed_at on auth.users
for each row
when (
  old.email_confirmed_at is null and new.email_confirmed_at is not null
  and old.confirmation_sent_at is not null and old.email = new.email
  and new.deleted_at is null and not new.is_anonymous
)
execute function kete_private.grant_admin_on_email_confirmation();
