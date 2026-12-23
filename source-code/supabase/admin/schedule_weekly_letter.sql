-- Run by hand in the Supabase SQL editor, after deploying the Edge Function
-- weekly-letter (with "Verify JWT" turned off) and setting its secrets.
-- Needs pg_net, pg_cron and the vault secret from schedule_company_digest.sql.
-- Monday 05:00, 06:00 and 07:00 UTC: the later runs send only what is missing.
select cron.schedule(
  'factorymind-weekly-letter',
  '0 5-7 * * 1',
  $$
  select net.http_post(
    url := 'https://idlrxntzoposgxkbuknl.supabase.co/functions/v1/weekly-letter',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'notify_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);
