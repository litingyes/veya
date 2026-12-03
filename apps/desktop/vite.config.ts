import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite-plus";
import electron from "vite-plugin-electron/simple";

export default defineConfig({
  plugins: [
    electron({
      main: { entry: "electron/main.ts" },
      preload: { input: "electron/preload.ts" },
    }),
    tailwindcss(),
  ],
  pack: {
    deps: {
      alwaysBundle: [/^@veya\//, /^zod$/],
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
    },
  },
  server: {
    host: "127.0.0.1",
    port: 5174,
    strictPort: true,
  },
});
