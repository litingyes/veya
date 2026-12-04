import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { CliError, type VeyaClient } from "../client.ts";
import { type Discovery } from "../discovery.ts";
import { printJson, printLines } from "../format.ts";
import { scenarioCommand } from "./scenario.ts";

function text(flags: Map<string, string | true>, name: string) {
  const value = flags.get(name);

  return typeof value === "string" ? value : undefined;
}

export async function actCommand(input: {
  command: string;
  client: VeyaClient;
  discovery: Discovery;
  id: string;
  flags: Map<string, string | true>;
  json: boolean;
}) {
  const { command, client, discovery, id, flags, json } = input;

  if (command === "scenario") {
    return scenarioCommand({
      client,
      id,
      flags,
      json,
      hubUrl: discovery.hubUrl,
    });
  }

  if (command === "screenshot") {
    const result = await client.command(id, { kind: "screenshot" });

    const artifactId = result.evidence?.screenshotArtifactId ?? "";

    if (!artifactId) {
      printLines(["the screenshot was not captured"]);

      return 1;
    }

    const out = text(flags, "out");

    if (out) {
      const bytes = await client.artifact(artifactId);

      const target = path.resolve(out);

      await writeFile(target, bytes);

      if (json) {
        printJson({ artifactId, path: target });
      } else {
        printLines([target]);
      }

      return 0;
    }

    const url = `${discovery.hubUrl}/v1/artifacts/${artifactId}`;

    if (json) {
      printJson({ artifactId, url });
    } else {
      printLines([url]);
    }

    return 0;
  }

  if (command === "perform") {
    const raw = text(flags, "steps");

    if (!raw) {
      printLines(["veya perform --steps <file|json>"]);

      return 3;
    }

    let steps: unknown;

    try {
      steps = raw.trimStart().startsWith("[")
        ? JSON.parse(raw)
        : JSON.parse(await readFile(raw, "utf8"));
    } catch {
      throw new CliError(
        "usage",
        "--steps must be a JSON array or a readable file",
        3,
      );
    }

    if (!Array.isArray(steps)) {
      throw new CliError("usage", "--steps must be a JSON array", 3);
    }

    const result = await client.command(id, {
      kind: "perform",
      steps,
      ...(text(flags, "timeout-ms")
        ? { timeoutMs: Number(text(flags, "timeout-ms")) }
        : {}),
    });

    if (json) {
      printJson(result);

      return result.ok ? 0 : 1;
    }

    printLines([
      result.ok
        ? "ok"
        : `failed${result.error ? `: ${result.error.message}` : ""}`,
      `session ${id}`,
      ...(result.traceId ? [`trace ${result.traceId}`] : []),
    ]);

    return result.ok ? 0 : 1;
  }

  return null;
}
