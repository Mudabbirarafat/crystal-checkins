import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // src/lib/supabase.ts and src/lib/reviews.ts guard themselves with
      // `import "server-only"`, which throws outside a Next build. The tests
      // here do not touch the database — they cover the logic around it — so
      // the guard is stubbed rather than worked around.
      "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // tests/live reaches the real Gemini API. It is deliberately not part of
    // `npm test`: this suite must pass on a laptop with no key, on a plane,
    // and in CI, and it must never fail because someone else's quota ran out.
    // `npm run ai:smoke` runs those, through vitest.live.config.ts.
    exclude: ["tests/live/**", "node_modules/**"],
    globals: false,
  },
});
