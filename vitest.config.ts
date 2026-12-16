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
    globals: false,
  },
});
