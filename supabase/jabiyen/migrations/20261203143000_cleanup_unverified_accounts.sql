create extension if not exists pg_cron with schema extensions;

do $outer$
begin
  if exists (select 1 from cron.job where jobname = 'jabiyen_cleanup_unverified_accounts') then
    perform cron.unschedule('jabiyen_cleanup_unverified_accounts');
  end if;
exception when undefined_table then
  null;
end
$outer$;

select cron.schedule(
  'jabiyen_cleanup_unverified_accounts',
  '* * * * *',
  $job$delete from public.users
    where email_verified_at is null
      and account_created_at < now() - interval '5 minutes'$job$
);
