export const config = {
  port: Number(process.env.PORT || 3001),
  supabaseUrl: process.env.JABIYEN_SUPABASE_URL || '',
  supabaseKey: process.env.JABIYEN_SUPABASE_SERVICE_ROLE_KEY || process.env.JABIYEN_SUPABASE_ANON_KEY || '',
  allowedOrigins: (process.env.JABIYEN_ALLOWED_ORIGINS || 'https://jabiyen.com,https://www.jabiyen.com,http://localhost:3000').split(',').map((origin) => origin.trim()).filter(Boolean),
};
