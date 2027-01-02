// Only accept a status document from a loopback Supabase instance.
import { readFileSync, appendFileSync } from "node:fs";
const status = JSON.parse(readFileSync(process.argv[2], "utf8"));
const api = new URL(status.API_URL);
const db = new URL(status.DB_URL);
if (process.env.CI !== "true" ||
    !["127.0.0.1", "localhost"].includes(api.hostname) ||
    !["127.0.0.1", "localhost"].includes(db.hostname) ||
    api.protocol !== "http:" || api.port !== "54321" || db.port !== "54322") {
  throw new Error("Refusing a non-disposable Supabase environment.");
}
const anon = status.ANON_KEY ?? status.PUBLISHABLE_KEY;
const service = status.SERVICE_ROLE_KEY ?? status.SECRET_KEY;
if (!anon || !service || !process.env.GITHUB_ENV) throw new Error("Local keys are unavailable.");
const env = {
  NEXT_PUBLIC_SUPABASE_URL: api.origin,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: anon,
  PHASE10_LOCAL_SERVICE_KEY: service,
  PHASE10_ISOLATED_RUN: "1",
};
for (const [name, value] of Object.entries(env)) {
  if (/[\r\n]/.test(value)) throw new Error("Unexpected line break.");
  if (name.includes("KEY")) console.log("::add-mask::" + value);
  appendFileSync(process.env.GITHUB_ENV, name + "=" + value + "\n");
}
console.log("Local-only DB and Auth environment verified.");
