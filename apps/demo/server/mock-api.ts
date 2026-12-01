import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";

const projects: string[] = [];

const activity = [
  { id: "a1", text: "Design review scheduled" },
  { id: "a2", text: "Sprint 12 started" },
];

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;

  res.setHeader("content-type", "application/json");

  res.end(JSON.stringify(body));
}

async function bodyOf(req: IncomingMessage) {
  const chunks: Buffer[] = [];

  for await (const chunk of req) {
    chunks.push(Buffer.from(chunk));
  }

  if (chunks.length === 0) {
    return {};
  }

  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export async function mockApi(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
) {
  const url = (req.url ?? "/").split("?")[0] ?? "/";

  if (url === "/api/revenue") {
    send(res, 500, { error: "revenue service unavailable" });

    return;
  }

  if (url === "/api/stats") {
    setTimeout(() => send(res, 200, { active: 12, overdue: 3 }), 2_500);

    return;
  }

  if (url === "/api/activity") {
    send(res, 200, { activity });

    return;
  }

  if (url === "/api/projects") {
    if (req.method === "POST") {
      const payload = await bodyOf(req);

      const name = typeof payload.name === "string" ? payload.name.trim() : "";

      if (!name) {
        send(res, 400, { error: "name is required" });

        return;
      }

      if (projects.includes(name)) {
        send(res, 409, { error: "project already exists" });

        return;
      }

      projects.push(name);

      send(res, 201, { project: { name } });

      return;
    }

    send(res, 200, { projects });

    return;
  }

  next();
}

export function startMockApi(port = 0) {
  const server = createServer((req, res) => {
    void mockApi(req, res, () => send(res, 404, { error: "not found" }));
  });

  return new Promise<{ server: Server; url: string }>((resolve) => {
    server.listen(port, "127.0.0.1", () => {
      const address = server.address();

      if (!address || typeof address === "string") {
        throw new Error("mock api did not bind a port");
      }

      resolve({ server, url: `http://127.0.0.1:${address.port}` });
    });
  });
}
