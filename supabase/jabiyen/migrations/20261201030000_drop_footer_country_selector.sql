BEGIN;

-- Country and currency market data now lives in public.countries.
-- The legacy footer-only table is no longer used by the application.
DROP TABLE IF EXISTS public.footer_country_selector;

COMMIT;
