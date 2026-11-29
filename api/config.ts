const parseOrigins = (value: string | undefined) =>
  (value || 'https://jabiyen.com,https://www.jabiyen.com,http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

export const config = {
  port: Number(process.env.PORT || 3001),
  supabaseUrl: process.env.JABIYEN_SUPABASE_URL || '',
  supabaseAnonKey: process.env.JABIYEN_SUPABASE_ANON_KEY || '',
  supabaseServiceKey: process.env.JABIYEN_SUPABASE_SERVICE_ROLE_KEY || '',
  allowedOrigins: parseOrigins(process.env.JABIYEN_ALLOWED_ORIGINS),
  isProduction: process.env.NODE_ENV === 'production',
};

export function getSupabaseConfig() {
  const url = config.supabaseUrl;
  const key = config.supabaseServiceKey || config.supabaseAnonKey;

  if (!url) {
    throw new Error('JABIYEN_SUPABASE_URL is not configured');
  }
  if (!key) {
    throw new Error('JABIYEN_SUPABASE_ANON_KEY or JABIYEN_SUPABASE_SERVICE_ROLE_KEY is not configured');
  }

  return {
    url,
    key,
    usingServiceRole: Boolean(config.supabaseServiceKey),
  };
}
