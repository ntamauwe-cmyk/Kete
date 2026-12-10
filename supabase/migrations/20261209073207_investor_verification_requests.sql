create table public.investor_verification_requests (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  request_version smallint not null check (request_version = 1),
  requested_at timestamptz not null default now()
);

alter table public.investor_verification_requests enable row level security;
revoke all on public.investor_verification_requests from public, anon, authenticated;
grant select (user_id, requested_at), insert (request_version)
  on public.investor_verification_requests to authenticated;

create policy "Investors read their verification request"
  on public.investor_verification_requests for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Investors save their verification request"
  on public.investor_verification_requests for insert to authenticated
  with check (user_id = (select auth.uid()));
