import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  eventEnvelopeSchema,
  type EventEnvelope,
  type Snapshot,
} from "@veya/protocol";

export function createStore(options: { root: string }) {
  const sessionDir = (id: string) => path.join(options.root, "sessions", id);

  const append = async (sessionId: string, event: EventEnvelope) => {
    const dir = sessionDir(sessionId);

    await mkdir(dir, { recursive: true });

    await appendFile(
      path.join(dir, "events.jsonl"),
      `${JSON.stringify(event)}\n`,
      "utf8",
    );
  };

  const saveSnapshot = async (sessionId: string, snapshot: Snapshot) => {
    const dir = path.join(sessionDir(sessionId), "snapshots");

    await mkdir(dir, { recursive: true });

    await writeFile(
      path.join(dir, `${snapshot.capturedAt}.json`),
      JSON.stringify(snapshot, null, 2),
      "utf8",
    );
  };

  const readEvents = async (sessionId: string) => {
    const file = path.join(sessionDir(sessionId), "events.jsonl");

    try {
      const content = await readFile(file, "utf8");

      return content
        .split("\n")
        .filter((line) => line.trim().length > 0)
        .map((line) => eventEnvelopeSchema.parse(JSON.parse(line)));
    } catch {
      return [];
    }
  };

  const writeArtifact = async (id: string, bytes: Uint8Array) => {
    const dir = path.join(options.root, "artifacts");

    await mkdir(dir, { recursive: true });

    await writeFile(path.join(dir, `${id}.png`), bytes);

    return id;
  };

  const artifactPath = (id: string) =>
    path.join(options.root, "artifacts", `${id}.png`);

  return { append, saveSnapshot, readEvents, writeArtifact, artifactPath };
}

export type EvidenceStore = ReturnType<typeof createStore>;
