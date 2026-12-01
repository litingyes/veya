#!/usr/bin/env node
import { startHub } from "./hub.ts";

const args = process.argv.slice(2);

function flag(name: string) {
  const index = args.indexOf(name);

  return index >= 0 ? args[index + 1] : undefined;
}

const port = Number(flag("--port") ?? process.env.VEYA_HUB_PORT ?? 7317);
const dataDir = flag("--data-dir") ?? process.env.VEYA_DATA_DIR ?? ".veya";

const hub = await startHub({
  port,
  dataDir,
  logger: (message) => process.stdout.write(`[veya] ${message}\n`),
});

process.stdout.write(
  `veya:ready ${JSON.stringify({ hub: hub.url, mcp: `${hub.url}/mcp` })}\n`,
);

const shutdown = () => {
  void hub.close().then(() => process.exit(0));
};

process.on("SIGINT", shutdown);

process.on("SIGTERM", shutdown);
