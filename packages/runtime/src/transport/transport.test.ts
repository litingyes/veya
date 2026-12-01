import { WebSocket, WebSocketServer } from "ws";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import {
  createTransport,
  type SocketLike,
  type TransportStatus,
} from "./transport.ts";

const server = new WebSocketServer({ port: 0 });

// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const connect = (url: string) => new WebSocket(url) as SocketLike;

let url = "";

function addressOf() {
  const address = server.address();

  return !address || typeof address === "string" ? null : address;
}

beforeAll(async () => {
  if (!addressOf()) {
    await new Promise<void>((resolve) => {
      server.once("listening", resolve);
    });
  }

  const address = addressOf();

  if (!address) {
    throw new Error("test server did not expose a port");
  }

  url = `ws://127.0.0.1:${address.port}/v1/runtime`;
});

afterAll(() => {
  server.close();
});

function textOf(data: unknown) {
  if (typeof data === "string") {
    return data;
  }

  if (ArrayBuffer.isView(data)) {
    return Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString(
      "utf8",
    );
  }

  return "";
}

function nextConnection() {
  return new Promise<WebSocket>((resolve) => {
    server.once("connection", resolve);
  });
}

describe("transport", () => {
  it("connects, reports open and flushes what it buffered", async () => {
    const statuses: TransportStatus[] = [];
    const connection = nextConnection();

    const transport = createTransport({
      url,
      createSocket: connect,
      onStatus: (status) => statuses.push(status),
    });

    transport.send({ op: "hello", sessionId: "ses_1" });

    const socket = await connection;

    const message = await new Promise<string>((resolve) => {
      socket.once("message", (data) => resolve(textOf(data)));
    });

    expect(statuses).toContain("open");
    expect(JSON.parse(message)).toEqual({ op: "hello", sessionId: "ses_1" });

    transport.close();
  });

  it("reconnects after the socket closes", async () => {
    const statuses: TransportStatus[] = [];
    const firstConnection = nextConnection();

    const transport = createTransport({
      url,
      createSocket: connect,
      retryMs: 10,
      onStatus: (status) => statuses.push(status),
    });

    const first = await firstConnection;

    const secondConnection = nextConnection();

    first.close();

    const second = await secondConnection;

    expect(statuses).toContain("reconnecting");
    expect(second.readyState).toBe(1);

    transport.close();

    second.close();
  });

  it("stops reconnecting after close", async () => {
    const connection = nextConnection();

    const transport = createTransport({
      url,
      createSocket: connect,
      retryMs: 10,
    });

    await connection;

    transport.close();

    expect(transport.status()).toBe("closed");
    expect(transport.queued()).toBe(0);
  });
});
