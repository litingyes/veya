import { defineConfig } from "vite-plus";
import { veyaPlugin } from "@veya/vite-plugin";
import { mockApi } from "./server/mock-api.ts";

export default defineConfig({
  plugins: [
    veyaPlugin({
      hubUrl: "ws://127.0.0.1:7317/v1/runtime",
      appName: "veya-demo",
    }),
    {
      name: "veya-demo-api",
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          void mockApi(req, res, next);
        });
      },
    },
  ],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
  },
});
