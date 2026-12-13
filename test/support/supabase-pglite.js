// In-memory Postgres with the parts of Supabase Auth that Kete's migrations rely on:
// anon/authenticated roles, auth.users, auth.sessions, auth.jwt(), auth.uid() and kete_admins.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

export const migrationSql = name => readFileSync(new URL(`../../supabase/migrations/${name}`, import.meta.url), 'utf8');

export async function supabaseDatabase(migrations) {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create table auth.sessions (id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
      created_at timestamptz default now(), updated_at timestamptz default now(), not_after timestamptz,
      refreshed_at timestamp, user_agent text, ip inet, aal text default 'aal1');
    create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt()->>'sub', '')::uuid $$;
    grant usage on schema auth to authenticated, anon;
    grant execute on all functions in schema auth to authenticated, anon;
    create table public.kete_admins (user_id uuid primary key references auth.users(id) on delete cascade);
    alter table public.kete_admins enable row level security;
    grant select on public.kete_admins to authenticated;
    create policy own on public.kete_admins for select to authenticated using (auth.uid() = user_id);
    grant usage on schema public to authenticated, anon;
  `);
  // Each entry is a migration file name, or { sql } for a stand-in a test needs between migrations.
  for (const item of migrations) await db.exec(typeof item === 'string' ? migrationSql(item) : item.sql);

  // Runs a query as a signed-in investor whose token carries the given session and sign-in method.
  async function as(uid, sid, method, sql, params = [], at = Math.floor(Date.now() / 1000)) {
    const amr = Array.isArray(method) ? method : [{ method, timestamp: at }];
    const claims = uid ? JSON.stringify({ sub: uid, session_id: sid, role: 'authenticated', amr }) : '';
    await db.query(`select set_config('request.jwt.claims', $1, false)`, [claims]);
    await db.exec(uid ? 'set role authenticated' : 'set role anon');
    try { return (await db.query(sql, params)).rows; }
    finally { await db.exec('reset role'); }
  }
  const rpc = async (...args) => Object.values((await as(...args))[0])[0];
  return { db, as, rpc };
}
