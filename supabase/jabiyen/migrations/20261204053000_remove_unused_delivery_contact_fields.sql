-- Delivery addresses use the authenticated customer's profile contact details.
-- These address-level fields are not part of the address contract.
alter table public.user_addresses
  drop column if exists full_name,
  drop column if exists phone_number;

notify pgrst, 'reload schema';
