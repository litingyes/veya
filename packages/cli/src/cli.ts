import { actCommand } from "./commands/act.ts";
import { readCommand } from "./commands/read.ts";
import { CliError, createClient, type CliSessionSummary } from "./client.ts";
import { readRuntimeFile, resolveDiscovery } from "./discovery.ts";
import { printJson, printLines, printTable } from "./format.ts";
import { capabilityLines } from "./views.ts";

const usage = `veya <command> [options]

Commands:
  status                          hub, MCP and session status
  pages                           list sessions
  open <url> [--mode human|agent] open a page in the product window
  context [--since] [--max-bytes] read the budgeted brief
  inspect                         full snapshot or page outline
  survey                          capability map of the current page
  signals [--viewport WxH]        evaluate R001-R009
  events [--type] [--trace]       recorded events
  screenshot [--out file]         capture the page
  perform --steps <file|json>     verified click/expect flow
  scenario --file <path>          run a verified scenario document
  capabilities                    what this Veya can do
  mcp                             MCP client configuration
  doctor                          check the app and discovery file

Global options:
  --hub <url>         override the hub URL
  --runtime-file <p>  override ~/.veya/runtime.json
  --session <id>      target a session
  --json              machine-readable output
`;

interface Parsed {
  command: string;
  positional: string[];
  flags: Map<string, string | true>;
}

function parse(argv: string[]) {
  const flags = new Map<string, string | true>();
  const positional: string[] = [];

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index] ?? "";

    if (!arg.startsWith("--")) {
      positional.push(arg);

      continue;
    }

    const equal = arg.indexOf("=");

    if (equal > 2) {
      flags.set(arg.slice(2, equal), arg.slice(equal + 1));

      continue;
    }

    const name = arg.slice(2);
    const next = argv[index + 1];

    if (next && !next.startsWith("--")) {
      flags.set(name, next);

      index += 1;

      continue;
    }

    flags.set(name, true);
  }

  const [command = "", ...rest] = positional;

  return { command, positional: rest, flags };
}

function text(flags: Parsed["flags"], name: string) {
  const value = flags.get(name);

  return typeof value === "string" ? value : undefined;
}

function enabled(flags: Parsed["flags"], name: string) {
  return flags.get(name) === true || flags.get(name) === "true";
}

function active(sessions: CliSessionSummary[]) {
  return sessions.filter((session) => session.replacedBy === null);
}

function newest(sessions: CliSessionSummary[]) {
  return sessions
    .toSorted((left, right) => left.startedAt - right.startedAt)
    .at(-1);
}

function selectSession(
  sessions: CliSessionSummary[],
  options: { wanted?: string; mode?: "human" | "agent" },
) {
  if (options.wanted) {
    return options.wanted;
  }

  const live = active(sessions);

  if (options.mode) {
    const match = newest(
      live.filter((session) => session.mode === options.mode),
    );

    if (match) {
      return match.id;
    }

    throw new CliError("no_session", `No ${options.mode} session is open.`, 2);
  }

  const agent = newest(live.filter((session) => session.mode === "agent"));
  const fallback = agent ?? newest(live);

  if (!fallback) {
    throw new CliError("no_session", "No Veya session is open.", 2);
  }

  return fallback.id;
}

export async function run(argv: string[]) {
  const parsed = parse(argv);

  if (
    argv.length === 0 ||
    enabled(parsed.flags, "help") ||
    parsed.command === "help"
  ) {
    process.stdout.write(usage);

    return 0;
  }

  try {
    const discovery = await resolveDiscovery({
      ...(text(parsed.flags, "hub") ? { hub: text(parsed.flags, "hub") } : {}),
      ...(text(parsed.flags, "runtime-file")
        ? { runtimeFile: text(parsed.flags, "runtime-file") }
        : {}),
    });

    const client = createClient(discovery.hubUrl);
    const json = enabled(parsed.flags, "json");
    const command = parsed.command;

    if (command === "status") {
      const [health, capabilities, sessions] = await Promise.all([
        client.health(),
        client.capabilities(),
        client.sessions(),
      ]);

      const counts: Record<string, number> = {};

      for (const session of active(sessions)) {
        counts[session.mode] = (counts[session.mode] ?? 0) + 1;
      }

      if (json) {
        printJson({ discovery, health, capabilities, sessions });

        return 0;
      }

      printLines([
        `${capabilities.app.name} ${capabilities.app.version} · protocol ${health.protocolVersion}`,
        `hub      ${discovery.hubUrl}`,
        `mcp      ${discovery.mcpUrl}`,
        `sessions ${sessions.length} (${
          Object.entries(counts)
            .map(([mode, count]) => `${mode} ${count}`)
            .join(", ") || "none"
        })`,
      ]);

      return 0;
    }

    if (command === "pages") {
      const sessions = await client.sessions();

      if (json) {
        printJson(sessions);

        return 0;
      }

      printTable(
        ["MODE", "EVIDENCE", "ROUTE", "ID"],
        active(sessions).map((session) => [
          session.mode,
          session.evidence,
          session.route,
          session.id,
        ]),
      );

      return 0;
    }

    if (command === "capabilities") {
      const capabilities = await client.capabilities();

      if (json) {
        printJson(capabilities);

        return 0;
      }

      printLines(capabilityLines(capabilities, discovery));

      return 0;
    }

    if (command === "mcp") {
      printJson({ mcpServers: { veya: { url: discovery.mcpUrl } } });

      return 0;
    }

    if (command === "doctor") {
      const runtime = await readRuntimeFile(discovery.runtimeFile);

      const health = await client.health();

      const capabilities = await client.capabilities();

      if (json) {
        printJson({ discovery, runtime, health, capabilities });

        return 0;
      }

      printLines([
        `hub       ${discovery.hubUrl} (${discovery.source})`,
        `mcp       ${discovery.mcpUrl}`,
        `runtime   ${runtime ? discovery.runtimeFile : "not found"}`,
        `health    ${health.ok ? "ok" : "failed"} · protocol ${health.protocolVersion}`,
        `version   ${capabilities.app.version}`,
        `sessions  ${health.sessions}`,
      ]);

      return 0;
    }

    if (command === "open") {
      const url = parsed.positional[0];

      if (!url) {
        throw new CliError("usage", "veya open <url>", 3);
      }

      const mode = text(parsed.flags, "mode");

      const sessions = await client.sessions();

      const id = selectSession(sessions, {
        mode: mode === "human" || mode === "agent" ? mode : undefined,
        wanted: text(parsed.flags, "session"),
      });

      const result = await client.command(id, {
        kind: "navigate",
        value: url,
      });

      if (json) {
        printJson(result);

        return result.ok ? 0 : 1;
      }

      printLines([
        result.ok ? `opened ${url} in ${mode ?? "agent"}` : "navigation failed",
        `session ${id}`,
      ]);

      return result.ok ? 0 : 1;
    }

    const sessions = await client.sessions();

    const id = selectSession(sessions, {
      wanted: text(parsed.flags, "session"),
    });

    const read = await readCommand({
      command,
      client,
      id,
      flags: parsed.flags,
      json,
    });

    if (read !== null) {
      return read;
    }

    const acted = await actCommand({
      command,
      client,
      discovery,
      id,
      flags: parsed.flags,
      json,
    });

    if (acted !== null) {
      return acted;
    }

    throw new CliError("usage", `Unknown command: ${command}\n\n${usage}`, 3);
  } catch (error) {
    if (error instanceof CliError) {
      if (enabled(parsed.flags, "json")) {
        printJson({
          ok: false,
          error: { code: error.code, message: error.message },
        });
      } else {
        process.stderr.write(`veya: ${error.message}\n`);
      }

      return error.exitCode;
    }

    throw error;
  }
}
