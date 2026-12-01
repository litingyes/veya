import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { type RuntimeLink } from "../session/session.ts";
import { type FallbackHandler } from "../config.ts";
import { type HubServices } from "../services.ts";
import { handleRequest } from "./routes.ts";
import { textOf } from "../text.ts";

export function createServers(options: {
  services: HubServices;
  fallback?: FallbackHandler;
  attachRuntime: (socket: RuntimeLink) => (raw: string) => void;
}) {
  const httpServer = createServer((req, res) => {
    void handleRequest(options.services, options.fallback, req, res);
  });

  const wsServer = new WebSocketServer({ noServer: true });

  httpServer.on("upgrade", (request, socket, head) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");

    if (url.pathname !== "/v1/runtime") {
      socket.destroy();

      return;
    }

    wsServer.handleUpgrade(request, socket, head, (client) => {
      wsServer.emit("connection", client, request);
    });
  });

  wsServer.on("connection", (client) => {
    const handle = options.attachRuntime({
      send: (payload) => {
        client.send(JSON.stringify(payload));
      },
      close: () => client.close(),
    });

    client.on("message", (data) => handle(textOf(data)));
  });

  return { httpServer, wsServer };
}
