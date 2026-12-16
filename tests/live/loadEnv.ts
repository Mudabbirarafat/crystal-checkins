/**
 * Loads .env into process.env for the live suite.
 *
 * Vitest does not read .env into process.env (Vite only exposes VITE_-prefixed
 * variables, and only to client code), and `vitest run` has no --env-file. So
 * the live config loads this first.
 *
 * Node 24's process.loadEnvFile is used where available; the fallback is a
 * minimal parser, because adding dotenv for one line in a test setup file is
 * not worth a dependency.
 */
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const envPath = fileURLToPath(new URL("../../.env", import.meta.url));

if (existsSync(envPath)) {
  if (typeof process.loadEnvFile === "function") {
    process.loadEnvFile(envPath);
  } else {
    for (const line of readFileSync(envPath, "utf8").split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      // Existing environment wins, so CI secrets are not clobbered by a
      // stray local .env.
      if (process.env[key] === undefined) {
        process.env[key] = trimmed.slice(eq + 1).trim();
      }
    }
  }
}
