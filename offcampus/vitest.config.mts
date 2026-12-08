import { defineConfig } from "vitest/config";
import path from "node:path";

// Unit tests live next to the code they test, named *.test.ts.
// They only cover "pure" logic (no database), so they run fast and offline.
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
});
