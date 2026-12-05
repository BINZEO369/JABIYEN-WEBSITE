begin;

create table if not exists public.email_delivery_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  order_id uuid references public.orders(id) on delete set null,
  order_number text,
  recipient_email text not null,
  email_type text not null,
  reason text not null,
  confirmation_stage text,
  subject text not null,
  status text not null default 'sending' check (status in ('sending', 'sent', 'failed')),
  provider_message_id text,
  provider_response jsonb,
  error_message text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  failed_at timestamptz
);

create index if not exists email_delivery_logs_user_created_idx
  on public.email_delivery_logs(user_id, created_at desc)
  where user_id is not null;
create index if not exists email_delivery_logs_order_created_idx
  on public.email_delivery_logs(order_id, created_at desc)
  where order_id is not null;
create index if not exists email_delivery_logs_recipient_created_idx
  on public.email_delivery_logs(recipient_email, created_at desc);
create index if not exists email_delivery_logs_type_status_created_idx
  on public.email_delivery_logs(email_type, status, created_at desc);

alter table public.email_delivery_logs enable row level security;
revoke all on table public.email_delivery_logs from anon, authenticated;
grant all on table public.email_delivery_logs to service_role;

commit;
