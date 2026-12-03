begin;

-- Compatibility stage: the new account API no longer writes contact data into
-- each address. Keep the legacy column temporarily for the currently deployed
-- checkout RPC, but allow new address inserts to omit it. Drop the column only
-- after both application deployments are confirmed on the new code.
alter table public.user_addresses
  alter column full_name drop not null;

commit;
