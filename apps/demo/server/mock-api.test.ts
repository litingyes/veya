import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { startMockApi } from "./mock-api.ts";

let base = "";
let close = () => {};

beforeAll(async () => {
  const started = await startMockApi();

  base = started.url;

  close = () => started.server.close();
});

afterAll(() => {
  close();
});

describe("mock api", () => {
  it("fails the revenue endpoint on purpose", async () => {
    const response = await fetch(`${base}/api/revenue`);

    expect(response.status).toBe(500);
  });

  it("creates a project and rejects the duplicate", async () => {
    const first = await fetch(`${base}/api/projects`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Atlas" }),
    });

    const second = await fetch(`${base}/api/projects`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Atlas" }),
    });

    expect(first.status).toBe(201);
    expect(second.status).toBe(409);
  });

  it("rejects a project without a name", async () => {
    const response = await fetch(`${base}/api/projects`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "  " }),
    });

    expect(response.status).toBe(400);
  });

  it("lists the projects it created", async () => {
    const response = await fetch(`${base}/api/projects`);

    const payload = await response.json();

    expect(payload.projects).toContain("Atlas");
  });
});
