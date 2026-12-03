create index if not exists user_verifications_lookup_idx
  on public.user_verifications (user_id, verification_type, verification_token_hash, token_expires_at)
  where verification_date is null;

create index if not exists users_email_lookup_idx
  on public.users (lower(email));
