import { type IncomingMessage, type ServerResponse } from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { PROTOCOL_VERSION } from "@veya/protocol";
import { type VeyaOperations } from "./ops.ts";
import { defineVeyaTools } from "./tools.ts";

async function readBody(req: IncomingMessage) {
  const chunks: Buffer[] = [];

  for await (const chunk of req) {
    chunks.push(Buffer.from(chunk));
  }

  return chunks.length === 0
    ? undefined
    : JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export function createMcpHandler(ops: VeyaOperations, path = "/mcp") {
  return async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");

    if (url.pathname !== path) {
      return false;
    }

    if (req.method !== "POST") {
      res.statusCode = 405;

      res.setHeader("allow", "POST");

      return true;
    }

    const body = await readBody(req);

    const server = new McpServer({ name: "veya", version: PROTOCOL_VERSION });

    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    defineVeyaTools(server, ops);

    await server.connect(transport);

    await transport.handleRequest(req, res, body);

    res.on("close", () => {
      void transport.close();

      void server.close();
    });

    return true;
  };
}
