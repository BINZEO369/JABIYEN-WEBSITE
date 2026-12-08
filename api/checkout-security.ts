import { requireUser } from './account';

const clean = (value: unknown) => String(value || '').trim();
const validDeliveryTypes = new Set(['Standard', 'Express']);

const profileContact = (user: any) => ({
  name: [clean(user?.first_name), clean(user?.last_name)].filter(Boolean).join(' '),
  phone: clean(user?.phone_number),
});

const hasValidProfileContact = (contact: { name: string; phone: string }) =>
  contact.name.length >= 2 && contact.name.length <= 120 && contact.phone.length >= 8 && contact.phone.length <= 24;

export async function getVerifiedCheckoutContext(req: any, db: any) {
  const auth = await requireUser(req);
  if (!auth.ok) return { ok: false as const, status: auth.status, error: auth.error };
  if (!auth.user.email_verified_at || auth.user.account_status !== 'active') return { ok: false as const, status: 403, error: 'A verified active account is required for checkout.' };
  const { data: addresses, error } = await db.from('user_addresses')
    .select('id,user_id,address_type,country,state_province,city,street_address,apartment_suite,postal_code,is_default')
    .eq('user_id', auth.user.id)
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(10);
  if (error) throw error;
  const { data: profile, error: profileError } = await db.from('user_profiles').select('profile_picture').eq('user_id', auth.user.id).maybeSingle();
  if (profileError) throw profileError;
  return { ok: true as const, user: auth.user, profile: { profile_picture: clean(profile?.profile_picture) || null }, contact: profileContact(auth.user), addresses: addresses || [] };
}

export async function getVerifiedCheckoutQuote(req: any, db: any) {
  const auth = await requireUser(req);
  if (!auth.ok) return { ok: false as const, status: auth.status, error: auth.error };
  if (!auth.user.email_verified_at || auth.user.account_status !== 'active') {
    return { ok: false as const, status: 403, error: 'A verified active account is required to check delivery.' };
  }

  const body = req.body || {};
  const addressId = clean(body.address_id);
  const deliveryType = clean(body.delivery_type || 'Standard');
  const items = Array.isArray(body.items) ? body.items : [];
  if (!addressId || !validDeliveryTypes.has(deliveryType) || items.length < 1 || items.length > 20) {
    return { ok: false as const, status: 400, error: 'A saved address, delivery method and valid cart are required.' };
  }

  const { data: address, error: addressError } = await db.from('user_addresses').select('*').eq('id', addressId).eq('user_id', auth.user.id).maybeSingle();
  if (addressError) throw addressError;
  if (!address) return { ok: false as const, status: 409, code: 'ADDRESS_REQUIRED', error: 'Please select a saved delivery address from your account.' };

  const contact = profileContact(auth.user);
  if (!hasValidProfileContact(contact)) {
    return { ok: false as const, status: 409, code: 'INCOMPLETE_ACCOUNT_PROFILE', error: 'Please add your full name and phone number to your Account profile before checkout.' };
  }

  let countryCode = clean(address.country_code).toUpperCase();
  if (!countryCode) {
    const { data: country, error: countryError } = await db.from('countries').select('country_code').eq('is_active', true).ilike('country_name', clean(address.country)).maybeSingle();
    if (countryError) throw countryError;
    countryCode = clean(country?.country_code).toUpperCase();
  }
  const city = clean(address.city);
  const state = clean(address.state_province);
  const postalCode = clean(address.postal_code);
  if (!/^[A-Z]{2}$/.test(countryCode) || !city || !clean(address.street_address)) {
    return { ok: false as const, status: 409, code: 'INCOMPLETE_ACCOUNT_ADDRESS', error: 'Please complete the country, city and street address in Account.' };
  }

  const pricedItems = await Promise.all(items.map(async (rawItem: any) => {
    const productId = Number(rawItem?.product_id);
    const quantity = Number(rawItem?.quantity);
    const variantId = rawItem?.variant_id == null || rawItem?.variant_id === '' ? null : Number(rawItem.variant_id);
    if (!Number.isSafeInteger(productId) || productId < 1 || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 10 || (variantId !== null && (!Number.isSafeInteger(variantId) || variantId < 1))) {
      return { valid: false as const, status: 400, error: 'One or more cart items are invalid.' };
    }

    const { data: product, error: productError } = await db.from('products').select('id,price,is_out_of_stock').eq('id', productId).maybeSingle();
    if (productError) throw productError;
    if (!product || product.is_out_of_stock) return { valid: false as const, status: 409, code: 'PRODUCT_UNAVAILABLE', error: 'A product in your cart is no longer available.' };

    let price = Number(product.price);
    if (variantId !== null) {
      const { data: variant, error: variantError } = await db.from('product_variants').select('id,product_id,price,is_active,stock').eq('id', variantId).eq('product_id', productId).maybeSingle();
      if (variantError) throw variantError;
      if (!variant?.is_active) return { valid: false as const, status: 409, code: 'VARIANT_UNAVAILABLE', error: 'A selected size or colour is no longer available.' };
      if (Number(variant.stock) < quantity) return { valid: false as const, status: 409, code: 'OUT_OF_STOCK', error: 'There is not enough stock for a selected size or colour.' };
      price = Number(variant.price);
    } else {
      const { count, error: variantCountError } = await db.from('product_variants').select('id', { count: 'exact', head: true }).eq('product_id', productId);
      if (variantCountError) throw variantCountError;
      if ((count || 0) > 0) return { valid: false as const, status: 409, code: 'VARIANT_REQUIRED', error: 'Please select a size and colour for each item.' };
    }
    if (!Number.isFinite(price) || price < 0) return { valid: false as const, status: 409, code: 'INVALID_PRICE', error: 'A valid product price is unavailable.' };
    return { valid: true as const, amount: price * quantity };
  }));
  const invalid = pricedItems.find((item: any) => !item.valid) as any;
  if (invalid) return { ok: false as const, status: invalid.status, code: invalid.code, error: invalid.error };
  const subtotal = pricedItems.reduce((sum: number, item: any) => sum + item.amount, 0);
  if (!(subtotal > 0) || subtotal > 10000000) return { ok: false as const, status: 409, error: 'The cart total is invalid.' };

  const { data: shipping, error: shippingError } = await db.rpc('get_jabiyen_shipping_quote', {
    p_country_code: countryCode,
    p_state: state,
    p_city: city,
    p_postal_code: postalCode,
    p_delivery_type: deliveryType,
    p_subtotal: subtotal,
  });
  if (shippingError) throw shippingError;
  if (!shipping?.ok || shipping.quote?.delivery_fee == null || shipping.quote?.quote_required) {
    return { ok: false as const, status: 409, code: 'ADDRESS_NOT_MATCHED', error: 'We could not match this address to a delivery area. Please make the country, city and postal code more specific in your Account.' };
  }

  return { ok: true as const, user: auth.user, contact, address, items, deliveryType, subtotal, quote: shipping.quote };
}
