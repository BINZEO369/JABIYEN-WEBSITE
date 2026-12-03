begin;

-- Serialize address creation per user. The parent user row lock ensures that
-- concurrent inserts for the same account count committed addresses in order.
create or replace function public.enforce_jabiyen_user_address_limit()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'UPDATE' then
    if new.user_id is distinct from old.user_id then
      raise exception using
        errcode = '23514',
        message = 'USER_ADDRESS_OWNER_IMMUTABLE';
    end if;
    return new;
  end if;

  perform 1
    from public.users u
   where u.id = new.user_id
   for update;

  if not found then
    raise exception using
      errcode = '23503',
      message = 'USER_ADDRESS_USER_REQUIRED';
  end if;

  if (select count(*) from public.user_addresses a where a.user_id = new.user_id) >= 2 then
    raise exception using
      errcode = '23514',
      message = 'USER_ADDRESS_LIMIT_REACHED';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_jabiyen_user_address_limit() from public, anon, authenticated;

drop trigger if exists user_addresses_enforce_two_per_user on public.user_addresses;
create trigger user_addresses_enforce_two_per_user
before insert or update on public.user_addresses
for each row execute function public.enforce_jabiyen_user_address_limit();

-- Address recipient contact is now sourced exclusively from public.users.
alter table public.user_addresses
  drop column if exists full_name,
  drop column if exists phone_number;

-- These user-level features have been removed from the storefront and API.
-- DROP (without CASCADE) intentionally fails if an unexpected dependency exists.
drop table if exists public.user_sizes;
drop table if exists public.user_favorite_brands;
drop table if exists public.user_preferences;

create or replace function public.create_jabiyen_account_cod_order(
  p_user_id uuid,
  p_address_id text,
  p_idempotency_key uuid,
  p_access_token_hash text,
  p_request_fingerprint text,
  p_delivery_type text,
  p_items jsonb
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_user record;
  v_address jsonb;
  v_country_code text;
  v_name text;
  v_phone text;
  v_email text;
  v_customer jsonb;
  v_shipping_preview jsonb;
  v_result jsonb;
  v_order_number text;
  v_checkout_id uuid;
begin
  if p_user_id is null or nullif(btrim(coalesce(p_address_id, '')), '') is null
     or p_idempotency_key is null
     or p_access_token_hash is null
     or p_access_token_hash !~ '^[0-9a-f]{64}$'
     or p_delivery_type not in ('Standard', 'Express') then
    return jsonb_build_object('ok', false, 'code', 'INVALID_CHECKOUT', 'message', 'Checkout request is invalid.');
  end if;

  select u.id, u.email, u.first_name, u.last_name, u.phone_number,
         u.email_verified_at, u.account_status
    into v_user
    from public.users u
   where u.id = p_user_id;

  if not found or v_user.email_verified_at is null or coalesce(v_user.account_status, '') <> 'active' then
    return jsonb_build_object('ok', false, 'code', 'VERIFIED_ACCOUNT_REQUIRED', 'message', 'A verified active account is required to place an order.');
  end if;

  select to_jsonb(a)
    into v_address
    from public.user_addresses a
   where a.id::text = btrim(p_address_id)
     and a.user_id = p_user_id;

  if v_address is null then
    return jsonb_build_object('ok', false, 'code', 'ADDRESS_REQUIRED', 'message', 'Please add a valid delivery address in your account.');
  end if;

  v_country_code := upper(nullif(btrim(coalesce(v_address->>'country_code', '')), ''));
  if v_country_code is null then
    select c.country_code into v_country_code
      from public.countries c
     where c.is_active
       and lower(c.country_name) = lower(btrim(coalesce(v_address->>'country', '')))
     limit 1;
  end if;

  v_name := nullif(btrim(concat_ws(
    ' ',
    nullif(btrim(coalesce(v_user.first_name, '')), ''),
    nullif(btrim(coalesce(v_user.last_name, '')), '')
  )), '');
  v_phone := nullif(btrim(coalesce(v_user.phone_number, '')), '');
  v_email := nullif(btrim(v_user.email), '');

  if v_name is null or char_length(v_name) not between 2 and 120
     or v_phone is null or char_length(v_phone) not between 8 and 24
     or v_email is null
     or v_country_code is null or v_country_code !~ '^[A-Z]{2}$'
     or nullif(btrim(coalesce(v_address->>'city', '')), '') is null
     or nullif(btrim(coalesce(v_address->>'street_address', '')), '') is null then
    return jsonb_build_object('ok', false, 'code', 'INCOMPLETE_ACCOUNT_PROFILE', 'message', 'Please add your full name and phone number to your Account profile before checkout.');
  end if;

  -- Match country/city/postal data before creating anything. The final order
  -- RPC recalculates the fee from the authoritative USD subtotal again.
  v_shipping_preview := public.get_jabiyen_shipping_quote(
    v_country_code,
    coalesce(v_address->>'state_province', ''),
    coalesce(v_address->>'city', ''),
    coalesce(v_address->>'postal_code', ''),
    p_delivery_type,
    0
  );
  if not coalesce((v_shipping_preview->>'ok')::boolean, false)
     or coalesce((v_shipping_preview->'quote'->>'quote_required')::boolean, false)
     or v_shipping_preview->'quote'->>'delivery_fee' is null then
    return jsonb_build_object('ok', false, 'code', 'ADDRESS_NOT_MATCHED', 'message', 'We could not match this address to a delivery area. Please make the country, city and postal code more specific.');
  end if;

  v_customer := jsonb_build_object(
    'name', v_name,
    'email', v_email,
    'phone', v_phone,
    'address', jsonb_build_object(
      'address_id', p_address_id,
      'line1', btrim(v_address->>'street_address'),
      'line2', nullif(btrim(coalesce(v_address->>'apartment_suite', '')), ''),
      'city', btrim(v_address->>'city'),
      'state', btrim(coalesce(v_address->>'state_province', '')),
      'district', btrim(coalesce(v_address->>'state_province', '')),
      'postal_code', btrim(coalesce(v_address->>'postal_code', '')),
      'country_code', v_country_code,
      'country', btrim(coalesce(v_address->>'country', v_country_code))
    ),
    'delivery_type', p_delivery_type,
    'quoted_delivery_fee', null
  );

  v_result := public.create_jabiyen_cod_order(
    p_idempotency_key,
    p_access_token_hash,
    p_request_fingerprint,
    v_customer,
    p_items
  );

  if coalesce((v_result->>'ok')::boolean, false) then
    v_order_number := v_result->'order'->>'order_number';
    select o.checkout_id into v_checkout_id
      from public.orders o
     where o.order_number = v_order_number;
    if v_checkout_id is not null then
      update public.checkout_sessions
         set customer_user_id = p_user_id
       where id = v_checkout_id;
      update public.orders
         set customer_user_id = p_user_id
       where checkout_id = v_checkout_id;
    end if;
  end if;

  return v_result;
end;
$$;

revoke all on function public.create_jabiyen_account_cod_order(uuid,text,uuid,text,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.create_jabiyen_account_cod_order(uuid,text,uuid,text,text,text,jsonb) to service_role;

notify pgrst, 'reload schema';
commit;
