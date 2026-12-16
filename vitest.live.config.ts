import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

/**
 * The live suite: the handful of tests that make real Gemini calls.
 *
 * Kept behind its own config so `npm test` stays offline, deterministic and
 * free. `npm run ai:smoke` runs these, and they are the only thing that can
 * answer the question you actually have before a deploy — does *this* key
 * reach *this* model and come back with JSON the parser accepts?
 *
 * Google retires models for newly created keys, so a model working on one
 * account proves nothing about another. That failure is a 404 at runtime and
 * it is much better found here.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(
        new URL("./tests/stubs/server-only.ts", import.meta.url),
      ),
    },
  },
  test: {
    environment: "node",
    include: ["tests/live/**/*.test.ts"],
    globals: false,
    // Vitest does not read .env into process.env; this does.
    setupFiles: ["./tests/live/loadEnv.ts"],
    // Real network calls against a free tier. Generous, and serial so two
    // requests do not collide with the per-minute rate limit.
    testTimeout: 30_000,
    fileParallelism: false,
  },
});
