import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { PROTOCOL_VERSION } from "@veya/protocol";
import { type VeyaOperations } from "./ops.ts";
import { defineVeyaTools } from "./tools.ts";

export async function serveMcpStdio(ops: VeyaOperations) {
  const server = new McpServer({ name: "veya", version: PROTOCOL_VERSION });

  defineVeyaTools(server, ops);

  await server.connect(new StdioServerTransport());

  return server;
}
