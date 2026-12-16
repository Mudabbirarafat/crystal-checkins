/**
 * Loads supabase/seed.json into the `reviews` table.
 *
 *   npm run db:seed
 *
 * Reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from .env via Node's
 * --env-file (see package.json). The key is never printed, and the script
 * refuses to run against a project whose URL it was not given explicitly.
 *
 * Upsert on (employee_id, period_month), so running it twice is a no-op
 * rather than a duplicate-key error or 114 extra rows.
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.error(
    "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set. Copy .env.example to .env and fill it in.",
  );
  process.exit(1);
}

const rows = JSON.parse(readFileSync(join(root, "supabase", "seed.json"), "utf8"));

const supabase = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// Chunked because PostgREST has a request body limit and 114 rows of prose is
// not nothing. 50 at a time is comfortably under it.
const CHUNK = 50;
let written = 0;

for (let i = 0; i < rows.length; i += CHUNK) {
  const chunk = rows.slice(i, i + CHUNK);
  const { error } = await supabase
    .from("reviews")
    .upsert(chunk, { onConflict: "employee_id,period_month" });

  if (error) {
    console.error(`Failed on rows ${i}–${i + chunk.length}: ${error.message}`);
    process.exit(1);
  }
  written += chunk.length;
}

const { count, error: countError } = await supabase
  .from("reviews")
  .select("*", { count: "exact", head: true });

if (countError) {
  console.error(`Wrote ${written} rows but could not count: ${countError.message}`);
  process.exit(1);
}

console.log(`Seeded ${written} reviews. The table now holds ${count}.`);
