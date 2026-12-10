-- Rule-based fraud monitoring over the security activity log, an administrator case queue,
-- and an order hold for high-severity or escalated cases. Additive except for replacing two
-- functions from 20261210125836 with versions that record the sign-in network and report holds.

create table public.kete_fraud_cases (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  rule text not null check (rule in (
    'verification_abuse', 'new_device_burst', 'network_spread', 'blocked_order_attempts', 'sensitive_change_unverified'
  )),
  severity text not null check (severity in ('medium', 'high')),
  status text not null default 'open' check (status in ('open', 'reviewing', 'escalated', 'dismissed', 'resolved')),
  opened_at timestamptz not null default now(),
  last_signal_at timestamptz not null default now(),
  signals integer not null default 1 check (signals > 0),
  evidence jsonb not null default '[]'::jsonb check (jsonb_typeof(evidence) = 'array'),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  review_note text check (char_length(review_note) <= 500)
);
create unique index kete_fraud_cases_active on public.kete_fraud_cases (user_id, rule)
  where status in ('open', 'reviewing', 'escalated');
create index kete_fraud_cases_queue on public.kete_fraud_cases (status, severity, last_signal_at desc);

create table public.kete_fraud_case_reviews (
  id bigint generated always as identity primary key,
  case_id bigint not null references public.kete_fraud_cases(id) on delete cascade,
  reviewer uuid references auth.users(id) on delete set null,
  decision text not null check (decision in ('reviewing', 'escalated', 'dismissed', 'resolved')),
  note text check (char_length(note) <= 500),
  reviewed_at timestamptz not null default now()
);

alter table public.kete_fraud_cases enable row level security;
alter table public.kete_fraud_case_reviews enable row level security;
revoke all on public.kete_fraud_cases, public.kete_fraud_case_reviews from public, anon, authenticated;
grant select on public.kete_fraud_cases, public.kete_fraud_case_reviews to authenticated;
create policy "Administrators read fraud cases" on public.kete_fraud_cases
  for select to authenticated using (exists (select 1 from public.kete_admins a where a.user_id = (select auth.uid())));
create policy "Administrators read fraud reviews" on public.kete_fraud_case_reviews
  for select to authenticated using (exists (select 1 from public.kete_admins a where a.user_id = (select auth.uid())));

create function kete_private.block_review_changes()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and not exists (select 1 from public.kete_fraud_cases where id = old.case_id) then
    return old;
  end if;
  raise exception 'Fraud case reviews are append-only';
end;
$$;
create trigger kete_fraud_case_reviews_append_only
before update or delete on public.kete_fraud_case_reviews
for each row execute function kete_private.block_review_changes();

-- Orders pause while a high-severity or escalated case is unresolved.
create function kete_private.account_on_hold(uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.kete_fraud_cases
    where user_id = uid and status in ('open', 'reviewing', 'escalated') and (severity = 'high' or status = 'escalated')
  );
$$;

create function kete_private.open_fraud_case(uid uuid, rule_name text, level text, event_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.kete_fraud_cases (user_id, rule, severity, evidence)
  values (uid, rule_name, level, jsonb_build_array(event_id))
  on conflict (user_id, rule) where status in ('open', 'reviewing', 'escalated') do update
  set signals = public.kete_fraud_cases.signals + 1,
      last_signal_at = now(),
      severity = case when excluded.severity = 'high' then 'high' else public.kete_fraud_cases.severity end,
      evidence = (
        select coalesce(jsonb_agg(value order by ordinality), '[]'::jsonb)
        from jsonb_array_elements(public.kete_fraud_cases.evidence || jsonb_build_array(event_id)) with ordinality
        where ordinality > jsonb_array_length(public.kete_fraud_cases.evidence) + 1 - 20
      );
end;
$$;

create function kete_private.evaluate_fraud_signals()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  recent integer;
  email_proven boolean;
  trusted boolean;
begin
  if new.event_type = 'device_verification_rejected' then
    select count(*) into recent from public.kete_security_events
    where user_id = new.user_id and event_type = 'device_verification_rejected' and occurred_at > new.occurred_at - interval '1 hour';
    if recent >= 3 then perform kete_private.open_fraud_case(new.user_id, 'verification_abuse', 'medium', new.id); end if;
  elsif new.event_type = 'device_registered' then
    select count(*) into recent from public.kete_security_events
    where user_id = new.user_id and event_type = 'device_registered' and occurred_at > new.occurred_at - interval '24 hours';
    if recent >= 3 then perform kete_private.open_fraud_case(new.user_id, 'new_device_burst', 'medium', new.id); end if;
  elsif new.event_type = 'sign_in' and new.detail ? 'network' then
    select count(distinct detail->>'network') into recent from public.kete_security_events
    where user_id = new.user_id and event_type = 'sign_in' and detail ? 'network' and occurred_at > new.occurred_at - interval '1 hour';
    if recent >= 3 then perform kete_private.open_fraud_case(new.user_id, 'network_spread', 'medium', new.id); end if;
  elsif new.event_type = 'order_blocked_unverified_device' then
    select count(*) into recent from public.kete_security_events
    where user_id = new.user_id and event_type = 'order_blocked_unverified_device' and occurred_at > new.occurred_at - interval '1 hour';
    if recent >= 3 then perform kete_private.open_fraud_case(new.user_id, 'blocked_order_attempts', 'medium', new.id); end if;
  elsif new.event_type in ('password_changed', 'passkey_removed', 'authenticator_removed', 'other_sessions_revoked') then
    -- A recovery or email link in this session proves control of the account email.
    select exists (
      select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]'::jsonb)) entry
      where entry->>'method' in ('recovery', 'otp', 'magiclink')
        and (entry->>'timestamp')::bigint > extract(epoch from now())::bigint - 3600
    ) into email_proven;
    select exists (
      select 1 from public.kete_devices
      where id = new.device_id and verified_at is not null and revoked_at is null
    ) into trusted;
    if not email_proven and not trusted then
      perform kete_private.open_fraud_case(new.user_id, 'sensitive_change_unverified', 'high', new.id);
    end if;
  end if;
  return null;
end;
$$;
create trigger kete_security_events_fraud_rules
after insert on public.kete_security_events
for each row execute function kete_private.evaluate_fraud_signals();

-- Record the sign-in network prefix (never the full address) so network spread can be measured.
create or replace function public.kete_register_session(device_secret text, device_label text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sid uuid := kete_private.current_session();
  digest bytea;
  device public.kete_devices;
  created boolean := false;
  linked uuid;
  network text;
begin
  if uid is null or sid is null then raise exception 'Sign in to register this device' using errcode = '28000'; end if;
  if device_secret !~ '^[A-Za-z0-9_-]{43}$' then raise exception 'Invalid device secret' using errcode = '22023'; end if;
  if device_label is null or char_length(btrim(device_label)) not between 1 and 80 then raise exception 'Invalid device label' using errcode = '22023'; end if;
  select case when s.ip is null then null when family(s.ip) = 4 then network(set_masklen(s.ip, 24))::text
    else network(set_masklen(s.ip, 48))::text end
  into network from auth.sessions s where s.id = sid and s.user_id = uid;
  if not found then raise exception 'This session has ended' using errcode = '28000'; end if;
  digest := sha256(convert_to(device_secret, 'UTF8'));
  select * into device from public.kete_devices where user_id = uid and secret_hash = digest;
  if not found then
    insert into public.kete_devices (user_id, secret_hash, label) values (uid, digest, btrim(device_label)) returning * into device;
    created := true;
    perform kete_private.log_event(uid, 'device_registered', 'database', device.id, jsonb_build_object('label', device.label));
  end if;
  if device.revoked_at is not null then
    return jsonb_build_object('status', 'revoked');
  end if;
  insert into public.kete_device_sessions (session_id, user_id, device_id) values (sid, uid, device.id)
  on conflict (session_id) do nothing
  returning session_id into linked;
  if linked is null then
    if (select device_id from public.kete_device_sessions where session_id = sid) is distinct from device.id then
      return jsonb_build_object('status', 'conflict');
    end if;
  else
    update public.kete_devices set last_seen_at = now() where id = device.id;
    perform kete_private.log_event(uid, 'sign_in', 'database', device.id, jsonb_strip_nulls(jsonb_build_object(
      'method', coalesce(auth.jwt()->'amr'->0->>'method', 'unknown'),
      'verified_device', device.verified_at is not null,
      'network', network)));
  end if;
  return jsonb_build_object('status', case when device.verified_at is null then 'unverified' else 'verified' end,
    'device_id', device.id, 'new_device', created);
end;
$$;

create or replace function public.kete_session_device_status()
returns jsonb language sql stable security definer set search_path = '' as $$
  with device as (
    select case when d.revoked_at is not null then 'revoked' when d.verified_at is null then 'unverified' else 'verified' end as status, d.id
    from public.kete_device_sessions ds join public.kete_devices d on d.id = ds.device_id
    where ds.session_id = kete_private.current_session() and ds.user_id = auth.uid()
  )
  select case
    when auth.uid() is null then jsonb_build_object('status', 'signed_out')
    when not exists (select 1 from auth.sessions s where s.id = kete_private.current_session() and s.user_id = auth.uid())
      then jsonb_build_object('status', 'session_ended')
    when kete_private.account_on_hold(auth.uid())
      then jsonb_build_object('status', 'held', 'device_status', coalesce((select status from device), 'unregistered'), 'device_id', (select id from device))
    else coalesce((select jsonb_build_object('status', status, 'device_id', id) from device), jsonb_build_object('status', 'unregistered'))
  end;
$$;

-- Administrators move a case through review. Every decision is kept in the review history.
create function public.kete_review_fraud_case(case_id bigint, decision text, note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  reviewer uuid := auth.uid();
  item public.kete_fraud_cases;
  clean_note text := nullif(btrim(note), '');
begin
  if not kete_private.is_admin() then raise exception 'Administrator access required' using errcode = '42501'; end if;
  if decision not in ('reviewing', 'escalated', 'dismissed', 'resolved') then raise exception 'Unsupported decision' using errcode = '22023'; end if;
  if decision <> 'reviewing' and (clean_note is null or char_length(clean_note) > 500) then
    raise exception 'Record a note of up to 500 characters for this decision' using errcode = '22023';
  end if;
  select * into item from public.kete_fraud_cases where id = case_id for update;
  if not found then raise exception 'Case not found' using errcode = 'P0002'; end if;
  if item.user_id = reviewer then raise exception 'Another administrator must review cases on your own account' using errcode = '42501'; end if;
  if item.status in ('dismissed', 'resolved') then raise exception 'This case is closed' using errcode = '22023'; end if;
  update public.kete_fraud_cases
  set status = decision, reviewed_by = reviewer, reviewed_at = now(), review_note = coalesce(clean_note, review_note)
  where id = case_id;
  insert into public.kete_fraud_case_reviews (case_id, reviewer, decision, note) values (case_id, reviewer, decision, clean_note);
  return jsonb_build_object('status', decision, 'hold', kete_private.account_on_hold(item.user_id));
end;
$$;

revoke all on function kete_private.account_on_hold(uuid) from public, anon, authenticated;
revoke all on function kete_private.open_fraud_case(uuid, text, text, bigint) from public, anon, authenticated;
revoke all on function kete_private.evaluate_fraud_signals() from public, anon, authenticated;
revoke all on function kete_private.block_review_changes() from public, anon, authenticated;
revoke all on function public.kete_review_fraud_case(bigint, text, text) from public, anon;
grant execute on function public.kete_review_fraud_case(bigint, text, text) to authenticated;
revoke all on function public.kete_register_session(text, text) from public, anon;
grant execute on function public.kete_register_session(text, text) to authenticated;
revoke all on function public.kete_session_device_status() from public, anon;
grant execute on function public.kete_session_device_status() to authenticated;
