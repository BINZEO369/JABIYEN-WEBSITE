BEGIN;

-- Delivery addresses now store a canonical ISO-3166-1 alpha-2 country code.
ALTER TABLE public.user_addresses
  ADD COLUMN IF NOT EXISTS country_code text;

-- Backfill from the user's account preference first, then from the legacy country name.
UPDATE public.user_addresses AS a
SET country_code = upper(u.country_code)
FROM public.users AS u
WHERE a.user_id = u.id
  AND a.country_code IS NULL
  AND u.country_code IS NOT NULL
  AND u.country_code ~ '^[A-Za-z]{2}$';

UPDATE public.user_addresses AS a
SET country_code = c.country_code
FROM public.countries AS c
WHERE a.country_code IS NULL
  AND lower(btrim(a.country)) = lower(btrim(c.country_name));

-- Existing legacy records without a reliable country used the storefront default.
UPDATE public.user_addresses
SET country_code = 'BD'
WHERE country_code IS NULL;

ALTER TABLE public.user_addresses
  ALTER COLUMN country_code SET NOT NULL;

ALTER TABLE public.user_addresses
  DROP CONSTRAINT IF EXISTS user_addresses_country_code_format;

ALTER TABLE public.user_addresses
  ADD CONSTRAINT user_addresses_country_code_format
  CHECK (country_code = upper(country_code) AND char_length(country_code) = 2);

CREATE INDEX IF NOT EXISTS user_addresses_country_code_idx
  ON public.user_addresses(country_code);

COMMIT;
