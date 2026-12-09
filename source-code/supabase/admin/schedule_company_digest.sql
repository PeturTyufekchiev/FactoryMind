-- Run by hand in the Supabase SQL editor, after deploying the Edge Function
-- notify-pending-companies (with "Verify JWT" turned off) and setting its secrets.
-- Every 30 minutes the database calls the function; it emails only when a new
-- company is waiting, and lists all waiting companies in one message.
create extension if not exists pg_net;
create extension if not exists pg_cron;

-- Store the same random value as the function's NOTIFY_CRON_SECRET.
-- Replace the placeholder before running; never commit the real value.
select vault.create_secret('REPLACE-WITH-NOTIFY-CRON-SECRET', 'notify_cron_secret');

select cron.schedule(
  'factorymind-company-digest',
  '*/30 * * * *',
  $$
  select net.http_post(
    url := 'https://idlrxntzoposgxkbuknl.supabase.co/functions/v1/notify-pending-companies',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'notify_cron_secret')
    ),
    body := '{}'::jsonb,
    -- A cold start of the function can take longer than the 5 s default.
    timeout_milliseconds := 30000
  );
  $$
);
