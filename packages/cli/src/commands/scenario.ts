import { readFile } from "node:fs/promises";
import { scenarioSchema } from "@veya/protocol";
import { CliError, type VeyaClient } from "../client.ts";
import { printJson, printLines } from "../format.ts";
import { scenarioLines } from "../views.ts";

function text(flags: Map<string, string | true>, name: string) {
  const value = flags.get(name);

  return typeof value === "string" ? value : undefined;
}

export async function scenarioCommand(input: {
  client: VeyaClient;
  id: string;
  flags: Map<string, string | true>;
  json: boolean;
  hubUrl: string;
}) {
  const file = text(input.flags, "file");

  if (!file) {
    printLines(["veya scenario --file <path>"]);

    return 3;
  }

  let raw: unknown;

  try {
    raw = JSON.parse(await readFile(file, "utf8"));
  } catch {
    throw new CliError(
      "usage",
      "--file must point at a readable JSON scenario",
      3,
    );
  }

  const parsed = scenarioSchema.safeParse(raw);

  if (!parsed.success) {
    throw new CliError(
      "usage",
      parsed.error.issues[0]?.message ?? "The scenario document is invalid",
      3,
    );
  }

  const report = await input.client.scenario(input.id, parsed.data);

  if (input.json) {
    printJson(report);

    return report.ok ? 0 : 1;
  }

  printLines(scenarioLines(report, input.hubUrl));

  return report.ok ? 0 : 1;
}
