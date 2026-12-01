BEGIN;

CREATE TABLE IF NOT EXISTS public.countries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code text NOT NULL UNIQUE CHECK (country_code = upper(country_code) AND char_length(country_code)=2),
  country_name text NOT NULL,
  calling_code text NOT NULL,
  currency_code text NOT NULL,
  currency_symbol text NOT NULL,
  language_code text NOT NULL DEFAULT 'en',
  timezone text NOT NULL DEFAULT 'UTC',
  is_rtl boolean NOT NULL DEFAULT false,
  is_default boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_account_settings ADD COLUMN IF NOT EXISTS country_code text;
CREATE INDEX IF NOT EXISTS countries_active_sort_idx ON public.countries(is_active, sort_order, country_name);
CREATE INDEX IF NOT EXISTS user_account_settings_country_idx ON public.user_account_settings(country_code);

INSERT INTO public.countries(country_code,country_name,calling_code,currency_code,currency_symbol,language_code,timezone,is_rtl,is_default,sort_order) VALUES
('BD','Bangladesh','+880','BDT','৳','bn','Asia/Dhaka',false,true,1),
('US','United States','+1','USD','$','en','America/New_York',false,false,2),
('GB','United Kingdom','+44','GBP','£','en','Europe/London',false,false,3),
('IN','India','+91','INR','₹','hi','Asia/Kolkata',false,false,4),
('SA','Saudi Arabia','+966','SAR','﷼','ar','Asia/Riyadh',true,false,5),
('AE','United Arab Emirates','+971','AED','د.إ','ar','Asia/Dubai',true,false,6),
('CA','Canada','+1','CAD','$','en','America/Toronto',false,false,7),
('AU','Australia','+61','AUD','$','en','Australia/Sydney',false,false,8),
('DE','Germany','+49','EUR','€','de','Europe/Berlin',false,false,9),
('FR','France','+33','EUR','€','fr','Europe/Paris',false,false,10),
('JP','Japan','+81','JPY','¥','ja','Asia/Tokyo',false,false,11),
('CN','China','+86','CNY','¥','zh','Asia/Shanghai',false,false,12),
('SG','Singapore','+65','SGD','$','en','Asia/Singapore',false,false,13),
('MY','Malaysia','+60','MYR','RM','ms','Asia/Kuala_Lumpur',false,false,14),
('PK','Pakistan','+92','PKR','₨','ur','Asia/Karachi',true,false,15),
('QA','Qatar','+974','QAR','﷼','ar','Asia/Qatar',true,false,16),
('KW','Kuwait','+965','KWD','د.ك','ar','Asia/Kuwait',true,false,17),
('IT','Italy','+39','EUR','€','it','Europe/Rome',false,false,18),
('ES','Spain','+34','EUR','€','es','Europe/Madrid',false,false,19),
('NL','Netherlands','+31','EUR','€','nl','Europe/Amsterdam',false,false,20),
('TR','Türkiye','+90','TRY','₺','tr','Europe/Istanbul',false,false,21)
ON CONFLICT(country_code) DO UPDATE SET
  country_name=excluded.country_name,
  calling_code=excluded.calling_code,
  currency_code=excluded.currency_code,
  currency_symbol=excluded.currency_symbol,
  language_code=excluded.language_code,
  timezone=excluded.timezone,
  is_rtl=excluded.is_rtl,
  is_default=excluded.is_default,
  sort_order=excluded.sort_order,
  updated_at=now();

UPDATE public.user_account_settings
SET country_code = COALESCE(country_code, 'BD')
WHERE country_code IS NULL;

COMMIT;
