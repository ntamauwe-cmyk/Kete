create table public.watchlist_collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (user_id, id)
);

create unique index watchlist_collections_owner_name_idx
  on public.watchlist_collections (user_id, lower(btrim(name)));

alter table public.watchlist_collections enable row level security;
revoke all on public.watchlist_collections from public, anon, authenticated;
grant select, delete on public.watchlist_collections to authenticated;
grant insert (name), update (name) on public.watchlist_collections to authenticated;

create policy "Investors manage their own watchlist collections"
  on public.watchlist_collections for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter table public.watchlist_items
  add column collection_id uuid,
  add column instrument_name text check (char_length(instrument_name) <= 160),
  add column instrument_symbol text check (char_length(instrument_symbol) <= 40),
  add column instrument_exchange text check (char_length(instrument_exchange) <= 40),
  add column research_note text check (char_length(research_note) <= 500),
  add column review_on date check (review_on between date '1900-01-01' and date '2200-12-31'),
  add constraint watchlist_items_own_collection
    foreign key (user_id, collection_id) references public.watchlist_collections (user_id, id)
    on delete set null (collection_id);

create index watchlist_items_owner_collection_idx
  on public.watchlist_items (user_id, collection_id)
  where collection_id is not null;
