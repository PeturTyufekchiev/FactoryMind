// Read-only checks against the configured Supabase API. Uses only its public frontend key.
// node --env-file=.env.local scripts/verify-anonymous-access.mjs
import { writeFile } from "node:fs/promises";
const url = process.env.VITE_SUPABASE_URL;
const key = process.env.VITE_SUPABASE_ANON_KEY;
if (!url || !key)
  throw Error("Configure the two public Supabase client variables first.");
const headers = { apikey: key, "Content-Type": "application/json" };
const health = await fetch(`${url}/auth/v1/health`, { headers });
if (!health.ok)
  throw Error(`Public key / Auth health check failed: HTTP ${health.status}`);
const results = [];
for (const table of [
  "profiles",
  "factories",
  "datasets",
  "production_shifts",
  "downtime_events",
  "simulation_scenarios",
  "simulation_results",
  "financial_parameters",
  "audit_events",
  "business_workspaces",
  "business_members",
  "business_invites",
  "business_portfolio_access",
  "business_branding",
  "machine_manuals",
]) {
  const response = await fetch(`${url}/rest/v1/${table}?select=*&limit=1`, {
    headers,
  });
  const body = await response.json();
  const passed = [401, 403].includes(response.status) && body.code === "42501";
  results.push({ table, status: response.status, code: body.code, passed });
}
const report = {
  checkedAt: new Date().toISOString(),
  projectUrl: url,
  authHealth: health.status,
  results,
  allPassed: results.every((r) => r.passed),
};
await writeFile(
  new URL("../reports/anonymous-access.json", import.meta.url),
  JSON.stringify(report, null, 2) + "\n",
);
console.log(JSON.stringify(report, null, 2));
if (!report.allPassed) process.exitCode = 1;
