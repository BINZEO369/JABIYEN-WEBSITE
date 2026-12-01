BEGIN;

-- Complete the currency master used by the countries table.
-- Rates are display-currency units per 1 USD; existing admin-managed rates are preserved.
INSERT INTO public.currency_rates (currency_code, currency_name, currency_symbol, exchange_rate, is_active, is_default)
VALUES
  ('AED', 'United Arab Emirates Dirham', 'د.إ', 3.6725, true, false),
  ('CAD', 'Canadian Dollar', '$', 1.427587, true, false),
  ('AUD', 'Australian Dollar', '$', 1.511942, true, false),
  ('EUR', 'Euro', '€', 0.918265, true, false),
  ('JPY', 'Japanese Yen', '¥', 159.631828, true, false),
  ('CNY', 'Chinese Yuan', '¥', 6.667649, true, false),
  ('SGD', 'Singapore Dollar', '$', 1.291075, true, false),
  ('MYR', 'Malaysian Ringgit', 'RM', 4.124543, true, false),
  ('PKR', 'Pakistani Rupee', '₨', 276.761271, true, false),
  ('QAR', 'Qatari Riyal', '﷼', 3.64, true, false),
  ('KWD', 'Kuwaiti Dinar', 'د.ك', 0.312476, true, false),
  ('TRY', 'Turkish Lira', '₺', 50.837285, true, false)
ON CONFLICT (currency_code) DO UPDATE SET
  currency_name = EXCLUDED.currency_name,
  currency_symbol = EXCLUDED.currency_symbol,
  exchange_rate = EXCLUDED.exchange_rate,
  is_active = EXCLUDED.is_active,
  updated_at = now();

COMMIT;
