-- Device verification, session management and a tamper-evident security activity log.
-- Additive only: no existing table policy changes, so no sign-in or data access can be lost.

create schema if not exists kete_private;
revoke all on schema kete_private from public, anon, authenticated;

create table public.kete_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  secret_hash bytea not null,
  label text not null check (char_length(label) between 1 and 80),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  verified_at timestamptz,
  revoked_at timestamptz,
  unique (user_id, secret_hash)
);

create table public.kete_device_sessions (
  session_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid not null references public.kete_devices(id) on delete cascade,
  linked_at timestamptz not null default now()
);
create index kete_device_sessions_device on public.kete_device_sessions (device_id);
create index kete_device_sessions_user on public.kete_device_sessions (user_id);

create table public.kete_security_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  occurred_at timestamptz not null default clock_timestamp(),
  event_type text not null check (event_type in (
    'sign_in', 'device_registered', 'device_verification_requested', 'device_verified',
    'device_verification_rejected', 'device_revoked', 'session_revoked', 'other_sessions_revoked',
    'sign_out', 'password_changed', 'passkey_added', 'passkey_removed',
    'authenticator_added', 'authenticator_removed', 'order_blocked_unverified_device'
  )),
  source text not null check (source in ('database', 'client')),
  session_id uuid,
  device_id uuid,
  detail jsonb not null default '{}'::jsonb check (pg_column_size(detail) <= 2048),
  prev_hash bytea,
  hash bytea not null
);
create index kete_security_events_user on public.kete_security_events (user_id, id desc);

alter table public.kete_devices enable row level security;
alter table public.kete_device_sessions enable row level security;
alter table public.kete_security_events enable row level security;
revoke all on public.kete_devices, public.kete_device_sessions, public.kete_security_events from public, anon, authenticated;
grant select (id, label, created_at, last_seen_at, verified_at, revoked_at) on public.kete_devices to authenticated;
grant select on public.kete_device_sessions to authenticated;
grant select on public.kete_security_events to authenticated;

create function kete_private.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.kete_admins where user_id = (select auth.uid()));
$$;
revoke all on function kete_private.is_admin() from public, anon, authenticated;

create policy "Investors read their own devices" on public.kete_devices
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Investors read their own device sessions" on public.kete_device_sessions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Investors read their own security events" on public.kete_security_events
  for select to authenticated using ((select auth.uid()) = user_id or exists (
    select 1 from public.kete_admins a where a.user_id = (select auth.uid())));

-- Append-only: block every update and delete, including by the table owner, except cascades on account deletion.
create function kete_private.block_event_changes()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and not exists (select 1 from auth.users where id = old.user_id) then
    return old;
  end if;
  raise exception 'Security events are append-only';
end;
$$;
create trigger kete_security_events_append_only
before update or delete on public.kete_security_events
for each row execute function kete_private.block_event_changes();

create function kete_private.event_hash(prev bytea, uid uuid, at timestamptz, kind text, src text, sid uuid, did uuid, info jsonb)
returns bytea language sql immutable set search_path = '' as $$
  select sha256(coalesce(prev, '\x'::bytea) || convert_to(concat_ws('|',
    uid::text, to_char(at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), kind, src,
    coalesce(sid::text, ''), coalesce(did::text, ''), info::text), 'UTF8'));
$$;

create function kete_private.log_event(uid uuid, kind text, src text, did uuid, info jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  previous bytea;
  at timestamptz := clock_timestamp();
  sid uuid := nullif(auth.jwt()->>'session_id', '')::uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('kete_security_events:' || uid::text, 0));
  select hash into previous from public.kete_security_events where user_id = uid order by id desc limit 1;
  insert into public.kete_security_events (user_id, occurred_at, event_type, source, session_id, device_id, detail, prev_hash, hash)
  values (uid, at, kind, src, sid, did, coalesce(info, '{}'::jsonb), previous,
    kete_private.event_hash(previous, uid, at, kind, src, sid, did, coalesce(info, '{}'::jsonb)));
end;
$$;
revoke all on function kete_private.log_event(uuid, text, text, uuid, jsonb) from public, anon, authenticated;

create function kete_private.current_session()
returns uuid language sql stable set search_path = '' as $$
  select nullif(auth.jwt()->>'session_id', '')::uuid;
$$;

-- Links the current Auth session to this browser's device secret. A new secret starts unverified.
create function public.kete_register_session(device_secret text, device_label text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sid uuid := kete_private.current_session();
  digest bytea;
  device public.kete_devices;
  created boolean := false;
  linked uuid;
begin
  if uid is null or sid is null then raise exception 'Sign in to register this device' using errcode = '28000'; end if;
  if device_secret !~ '^[A-Za-z0-9_-]{43}$' then raise exception 'Invalid device secret' using errcode = '22023'; end if;
  if device_label is null or char_length(btrim(device_label)) not between 1 and 80 then raise exception 'Invalid device label' using errcode = '22023'; end if;
  if not exists (select 1 from auth.sessions where id = sid and user_id = uid) then raise exception 'This session has ended' using errcode = '28000'; end if;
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
    perform kete_private.log_event(uid, 'sign_in', 'database', device.id,
      jsonb_build_object('method', coalesce(auth.jwt()->'amr'->0->>'method', 'unknown'), 'verified_device', device.verified_at is not null));
  end if;
  return jsonb_build_object('status', case when device.verified_at is null then 'unverified' else 'verified' end,
    'device_id', device.id, 'new_device', created);
end;
$$;

-- Trusts the device only when the current session was created from an emailed sign-in link within ten minutes.
create function public.kete_verify_device(device_secret text, device_label text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sid uuid := kete_private.current_session();
  digest bytea;
  device public.kete_devices;
  email_link_at bigint;
begin
  if uid is null or sid is null then raise exception 'Sign in to verify this device' using errcode = '28000'; end if;
  if device_secret !~ '^[A-Za-z0-9_-]{43}$' then raise exception 'Invalid device secret' using errcode = '22023'; end if;
  if not exists (select 1 from auth.sessions where id = sid and user_id = uid) then raise exception 'This session has ended' using errcode = '28000'; end if;
  select max((entry->>'timestamp')::bigint) into email_link_at
  from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]'::jsonb)) entry
  where entry->>'method' in ('otp', 'magiclink');
  if email_link_at is null or email_link_at < extract(epoch from now())::bigint - 600 then
    perform kete_private.log_event(uid, 'device_verification_rejected', 'database', null, jsonb_build_object('reason', 'no_recent_email_link'));
    return jsonb_build_object('status', 'rejected', 'reason', 'no_recent_email_link');
  end if;
  digest := sha256(convert_to(device_secret, 'UTF8'));
  select * into device from public.kete_devices where user_id = uid and secret_hash = digest;
  if not found then
    insert into public.kete_devices (user_id, secret_hash, label)
    values (uid, digest, coalesce(nullif(btrim(left(device_label, 80)), ''), 'Browser')) returning * into device;
  elsif device.revoked_at is not null then
    perform kete_private.log_event(uid, 'device_verification_rejected', 'database', device.id, jsonb_build_object('reason', 'device_revoked'));
    return jsonb_build_object('status', 'rejected', 'reason', 'device_revoked');
  end if;
  insert into public.kete_device_sessions (session_id, user_id, device_id) values (sid, uid, device.id)
  on conflict (session_id) do nothing;
  if (select device_id from public.kete_device_sessions where session_id = sid) is distinct from device.id then
    perform kete_private.log_event(uid, 'device_verification_rejected', 'database', device.id, jsonb_build_object('reason', 'session_on_other_device'));
    return jsonb_build_object('status', 'rejected', 'reason', 'session_on_other_device');
  end if;
  update public.kete_devices set verified_at = coalesce(verified_at, now()), last_seen_at = now() where id = device.id;
  perform kete_private.log_event(uid, 'device_verified', 'database', device.id, jsonb_build_object('label', device.label));
  return jsonb_build_object('status', 'verified', 'device_id', device.id);
end;
$$;

-- Server routes call this with the investor's own token before any order or funding action.
create function public.kete_session_device_status()
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when auth.uid() is null then jsonb_build_object('status', 'signed_out')
    when not exists (select 1 from auth.sessions s where s.id = kete_private.current_session() and s.user_id = auth.uid())
      then jsonb_build_object('status', 'session_ended')
    else coalesce((
      select jsonb_build_object('status', case when d.revoked_at is not null then 'revoked'
        when d.verified_at is null then 'unverified' else 'verified' end, 'device_id', d.id)
      from public.kete_device_sessions ds join public.kete_devices d on d.id = ds.device_id
      where ds.session_id = kete_private.current_session() and ds.user_id = auth.uid()
    ), jsonb_build_object('status', 'unregistered'))
  end;
$$;

create function public.kete_list_sessions()
returns table (session_id uuid, created_at timestamptz, last_active_at timestamptz, expires_at timestamptz,
  user_agent text, ip_prefix text, assurance text, is_current boolean, device_id uuid, device_label text, device_verified boolean)
language sql stable security definer set search_path = '' as $$
  select s.id, s.created_at, greatest(s.updated_at, s.refreshed_at at time zone 'UTC'), s.not_after,
    left(s.user_agent, 200),
    case when s.ip is null then null when family(s.ip) = 4 then network(set_masklen(s.ip, 24))::text
      else network(set_masklen(s.ip, 48))::text end,
    s.aal::text, s.id = kete_private.current_session(), d.id, d.label,
    d.verified_at is not null and d.revoked_at is null
  from auth.sessions s
  left join public.kete_device_sessions ds on ds.session_id = s.id
  left join public.kete_devices d on d.id = ds.device_id
  where s.user_id = auth.uid()
  order by greatest(s.updated_at, s.refreshed_at at time zone 'UTC') desc nulls last;
$$;

create function public.kete_revoke_session(target uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in to manage sessions' using errcode = '28000'; end if;
  delete from auth.sessions where id = target and user_id = uid;
  if not found then raise exception 'Session not found' using errcode = 'P0002'; end if;
  perform kete_private.log_event(uid, 'session_revoked', 'database',
    (select device_id from public.kete_device_sessions where session_id = target),
    jsonb_build_object('session', target, 'own_session', target = kete_private.current_session()));
end;
$$;

create function public.kete_revoke_other_sessions()
returns integer language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); removed integer;
begin
  if uid is null or kete_private.current_session() is null then raise exception 'Sign in to manage sessions' using errcode = '28000'; end if;
  delete from auth.sessions where user_id = uid and id <> kete_private.current_session();
  get diagnostics removed = row_count;
  perform kete_private.log_event(uid, 'other_sessions_revoked', 'database', null, jsonb_build_object('count', removed));
  return removed;
end;
$$;

create function public.kete_revoke_device(target uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); removed integer;
begin
  if uid is null then raise exception 'Sign in to manage devices' using errcode = '28000'; end if;
  update public.kete_devices set revoked_at = coalesce(revoked_at, now()) where id = target and user_id = uid;
  if not found then raise exception 'Device not found' using errcode = 'P0002'; end if;
  delete from auth.sessions where user_id = uid and id in (select session_id from public.kete_device_sessions where device_id = target);
  get diagnostics removed = row_count;
  perform kete_private.log_event(uid, 'device_revoked', 'database', target, jsonb_build_object('sessions_ended', removed));
  return removed;
end;
$$;

-- Events only the browser can observe. They are labelled as client-reported.
create function public.kete_record_security_event(event_type text, detail jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in to record account activity' using errcode = '28000'; end if;
  if event_type not in ('sign_out', 'password_changed', 'passkey_added', 'passkey_removed', 'authenticator_added',
    'authenticator_removed', 'device_verification_requested', 'order_blocked_unverified_device') then
    raise exception 'Unsupported activity type' using errcode = '22023';
  end if;
  if detail is null or jsonb_typeof(detail) <> 'object' or pg_column_size(detail) > 512 then
    raise exception 'Invalid activity detail' using errcode = '22023';
  end if;
  perform kete_private.log_event(uid, event_type, 'client',
    (select device_id from public.kete_device_sessions where session_id = kete_private.current_session()), detail);
end;
$$;

-- Administrators recompute each investor's hash chain to detect altered or missing entries.
create function public.kete_verify_security_log(target uuid default null)
returns table (user_id uuid, events bigint, first_break bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not kete_private.is_admin() then raise exception 'Administrator access required' using errcode = '42501'; end if;
  return query
  with ordered as (
    select e.*, lag(e.hash) over (partition by e.user_id order by e.id) as expected_prev
    from public.kete_security_events e where target is null or e.user_id = target
  )
  select o.user_id, count(*)::bigint,
    min(o.id) filter (where o.prev_hash is distinct from o.expected_prev
      or o.hash <> kete_private.event_hash(o.prev_hash, o.user_id, o.occurred_at, o.event_type, o.source, o.session_id, o.device_id, o.detail))
  from ordered o group by o.user_id;
end;
$$;

do $$
declare fn text;
begin
  foreach fn in array array[
    'kete_register_session(text, text)', 'kete_verify_device(text, text)', 'kete_session_device_status()',
    'kete_list_sessions()', 'kete_revoke_session(uuid)', 'kete_revoke_other_sessions()', 'kete_revoke_device(uuid)',
    'kete_record_security_event(text, jsonb)', 'kete_verify_security_log(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', fn);
    execute format('grant execute on function public.%s to authenticated', fn);
  end loop;
end;
$$;
revoke all on function kete_private.event_hash(bytea, uuid, timestamptz, text, text, uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function kete_private.current_session() from public, anon, authenticated;
revoke all on function kete_private.block_event_changes() from public, anon, authenticated;
