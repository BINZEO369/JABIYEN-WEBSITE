begin;

-- Link checkout records to the authenticated JABIYEN customer without exposing
-- customer-entered identity fields to the order endpoint.
alter table public.checkout_sessions
  add column if not exists customer_user_id uuid;
alter table public.orders
  add column if not exists customer_user_id uuid;

create index if not exists checkout_sessions_customer_user_idx
  on public.checkout_sessions (customer_user_id, created_at desc)
  where customer_user_id is not null;
create index if not exists orders_customer_user_idx
  on public.orders (customer_user_id, created_at desc)
  where customer_user_id is not null;

-- Only the service role may call this function. It validates the authenticated
-- customer and address in the database, then passes only trusted server-built
-- customer data into the existing USD/variant-aware order function.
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

  v_name := nullif(btrim(coalesce(v_address->>'full_name', '')), '');
  if v_name is null then
    v_name := nullif(btrim(concat_ws(' ', v_user.first_name, v_user.last_name)), '');
  end if;
  v_phone := nullif(btrim(coalesce(v_address->>'phone_number', v_user.phone_number, '')), '');
  v_email := nullif(btrim(v_user.email), '');

  if v_name is null or char_length(v_name) not between 2 and 120
     or v_phone is null or char_length(v_phone) not between 8 and 24
     or v_email is null
     or v_country_code is null or v_country_code !~ '^[A-Z]{2}$'
     or nullif(btrim(coalesce(v_address->>'city', '')), '') is null
     or nullif(btrim(coalesce(v_address->>'street_address', '')), '') is null then
    return jsonb_build_object('ok', false, 'code', 'INCOMPLETE_ACCOUNT_ADDRESS', 'message', 'Please complete your name, phone, country, city and street address in your account.');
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

commit;
