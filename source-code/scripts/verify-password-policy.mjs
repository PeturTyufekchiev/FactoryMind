// Negative-only signup check: a seven-character test value must be rejected before account creation.
// Uses a reserved .invalid address, never a real user's password.
import { writeFile } from "node:fs/promises";
const url = process.env.VITE_SUPABASE_URL,
  key = process.env.VITE_SUPABASE_ANON_KEY;
if (!url || !key)
  throw Error("Public Supabase client configuration is required.");
const response = await fetch(`${url}/auth/v1/signup`, {
  method: "POST",
  headers: { apikey: key, "Content-Type": "application/json" },
  body: JSON.stringify({
    email: "factorymind-policy-check@example.invalid",
    password: "1234567",
  }),
});
const body = await response.json();
const report = {
  checkedAt: new Date().toISOString(),
  minimumPasswordLength: 8,
  testPasswordLength: 7,
  httpStatus: response.status,
  errorCode: body.error_code ?? body.code,
  passed:
    response.status === 422 &&
    (body.error_code ?? body.code) === "weak_password",
};
await writeFile(
  new URL("../reports/password-policy.json", import.meta.url),
  JSON.stringify(report, null, 2) + "\n",
);
console.log(JSON.stringify(report, null, 2));
if (!report.passed) process.exitCode = 1;
