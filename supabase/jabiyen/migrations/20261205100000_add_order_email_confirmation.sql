begin;

alter table public.orders
  add column if not exists confirmation_token_hash text,
  add column if not exists confirmation_expires_at timestamptz,
  add column if not exists confirmed_at timestamptz;

create index if not exists orders_confirmation_token_hash_idx
  on public.orders (confirmation_token_hash)
  where confirmation_token_hash is not null;

commit;
