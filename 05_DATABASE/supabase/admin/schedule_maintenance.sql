-- Run only after migrations 007-009, as project administrator.
-- Enable pg_cron from Supabase Database Extensions if not installed.
create extension if not exists pg_cron;
select cron.schedule('factorymind-maintenance-alerts','*/30 * * * *', 'select private.refresh_maintenance_alerts(null);');
