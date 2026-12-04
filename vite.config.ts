import { defineConfig } from "vitest/config";

// BASE_PATH lets the Foundry Arcade self-host the game at /play/lumen-deep/.
// The default "./" keeps every asset relative so the build works from any folder.
export default defineConfig({
  base: process.env.BASE_PATH || "./",
  test: { environment: "node", include: ["tests/**/*.test.ts"] }
});
