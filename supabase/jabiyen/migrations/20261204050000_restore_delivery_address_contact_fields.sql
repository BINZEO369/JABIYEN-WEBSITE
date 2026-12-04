-- Keep delivery addresses self-contained for checkout and account management.
-- The profile-only cleanup removed these fields, but the address form and
-- existing customer data contract still require them.
alter table public.user_addresses
  add column if not exists full_name text,
  add column if not exists phone_number text;

comment on column public.user_addresses.full_name is 'Recipient name for this delivery address';
comment on column public.user_addresses.phone_number is 'Recipient contact number for this delivery address';

notify pgrst, 'reload schema';
