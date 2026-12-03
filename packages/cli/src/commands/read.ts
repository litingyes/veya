import { type ContextDocument, type Signal } from "@veya/protocol";
import { type VeyaClient } from "../client.ts";
import { printJson, printLines, printTable } from "../format.ts";
import { briefLines, failingSignals, surveyLines } from "../views.ts";

function text(flags: Map<string, string | true>, name: string) {
  const value = flags.get(name);

  return typeof value === "string" ? value : undefined;
}

function viewportOf(value: string | undefined) {
  if (!value) {
    return undefined;
  }

  const match = /^(\d+)x(\d+)$/u.exec(value);

  if (!match?.[1] || !match[2]) {
    return null;
  }

  return { width: Number(match[1]), height: Number(match[2]) };
}

export async function readCommand(input: {
  command: string;
  client: VeyaClient;
  id: string;
  flags: Map<string, string | true>;
  json: boolean;
}) {
  const { command, client, id, flags, json } = input;

  if (command === "context") {
    const context: ContextDocument | null = await client.context(id, {
      ...(text(flags, "since") ? { since: text(flags, "since") } : {}),
      ...(text(flags, "max-bytes")
        ? { maxBytes: Number(text(flags, "max-bytes")) }
        : {}),
    });

    if (json) {
      printJson(context);

      return context ? 0 : 1;
    }

    if (!context) {
      printLines(["no context is available yet"]);

      return 1;
    }

    printLines(briefLines(context));

    return 0;
  }

  if (command === "inspect") {
    const detail = await client.detail(id);

    if (json) {
      printJson(detail.snapshot);

      return detail.snapshot ? 0 : 1;
    }

    const snapshot = detail.snapshot;

    if (!snapshot) {
      printLines(["no snapshot is available yet"]);

      return 1;
    }

    printLines([
      `${snapshot.route} · ${snapshot.channel.runtime ? "white-box" : "black-box"}`,
      `components ${snapshot.components.length} · outline ${snapshot.outline?.length ?? 0}`,
    ]);

    return 0;
  }

  if (command === "survey") {
    const survey = await client.survey(id);

    if (json) {
      printJson(survey);

      return survey ? 0 : 1;
    }

    if (!survey) {
      printLines(["no page snapshot is available yet"]);

      return 1;
    }

    printLines(surveyLines(survey));

    return 0;
  }

  if (command === "signals") {
    const viewport = viewportOf(text(flags, "viewport"));

    if (viewport === null) {
      printLines(["--viewport must look like 390x844"]);

      return 3;
    }

    const signals: Signal[] = await client.signals(id, viewport);

    const failing = failingSignals(signals);

    if (json) {
      printJson(signals);

      return 0;
    }

    if (failing.length === 0) {
      printLines(["no failing signal"]);

      return 0;
    }

    printLines(
      failing.map(
        (signal) =>
          `${signal.rule} ${signal.severity} — ${signal.title}: ${signal.summary}`,
      ),
    );

    return 0;
  }

  if (command === "events") {
    const events = await client.events(id, {
      ...(text(flags, "type") ? { type: text(flags, "type") } : {}),
      ...(text(flags, "trace") ? { trace: text(flags, "trace") } : {}),
      ...(text(flags, "limit") ? { limit: Number(text(flags, "limit")) } : {}),
    });

    if (json) {
      printJson(events);

      return 0;
    }

    printTable(
      ["SEQ", "TYPE", "TRACE"],
      events.map((event) => [String(event.seq), event.type, event.traceId]),
    );

    return 0;
  }

  return null;
}
