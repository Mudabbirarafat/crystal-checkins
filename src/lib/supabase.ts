import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * The Supabase client — server-side only.
 *
 * The browser in this app never talks to Supabase. Every read and write goes
 * through a server component or a route handler, which is why the key here is
 * the service_role key and why neither variable carries a NEXT_PUBLIC_ prefix.
 *
 * That shape is a deliberate choice over the more common "anon key in the
 * browser + RLS policies" setup, and the reason is the hardcoded login. RLS
 * policies are written against `auth.uid()`, and there is no Supabase auth
 * here to populate it — so policies could only ever say "allow everyone",
 * which is not a policy. Rather than ship tables that are readable by anyone
 * holding a public key, the tables have RLS enabled with *no* policies (so the
 * anon key can read nothing at all) and the only credential that can reach
 * them lives on the server, where the manager/report check in directory.ts
 * runs before every query.
 *
 * The honest trade-off: authorisation is now enforced by application code
 * rather than by the database. With real Supabase Auth I would push it back
 * down into RLS. That is written up in docs/AI_NOTE.md as a known limitation.
 *
 * `import "server-only"` makes this a build error rather than a 3am incident
 * if someone later imports it from a client component.
 */

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (client) return client;

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error(
      "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set. Copy .env.example to .env.",
    );
  }

  client = createClient(url, key, {
    auth: {
      // There is no end-user Supabase session to persist or refresh; this is a
      // trusted server key used for one request at a time.
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return client;
}
