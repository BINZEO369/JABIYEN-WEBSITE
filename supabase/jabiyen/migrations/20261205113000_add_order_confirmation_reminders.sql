begin;

alter table public.orders
  add column if not exists reminder_token_hash text,
  add column if not exists reminder_expires_at timestamptz,
  add column if not exists reminder_sent_at timestamptz,
  add column if not exists incomplete_at timestamptz;

alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('pending_confirmation', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'returned', 'incomplete'));

create index if not exists orders_confirmation_reminder_due_idx
  on public.orders (confirmation_expires_at)
  where status = 'pending_confirmation' and confirmation_token_hash is not null;

create index if not exists orders_reminder_due_idx
  on public.orders (reminder_expires_at)
  where status = 'pending_confirmation' and reminder_token_hash is not null;

commit;
