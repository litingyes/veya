import { type EventEnvelope, type JsonValue } from "@veya/protocol";

const max = 160;

function text(value: JsonValue | undefined) {
  if (value === undefined) {
    return "";
  }

  if (typeof value === "string") {
    return value;
  }

  return JSON.stringify(value);
}

function trim(value: string) {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function summaryOf(event: EventEnvelope) {
  const payload = event.payload;

  switch (event.type) {
    case "session.hello": {
      return `runtime connected at ${text(payload.route)}`;
    }

    case "session.replaced": {
      return `replaced ${text(payload.previousSessionId)}`;
    }

    case "interaction.started": {
      const kind = text(payload.kind);
      const label = text(payload.label);
      const target = text(payload.componentId ?? payload.target);

      return [kind, label && `"${label}"`, target && `on ${target}`]
        .filter(Boolean)
        .join(" ");
    }

    case "interaction.completed": {
      return `${text(payload.outcome)} after ${text(payload.durationMs)}ms`;
    }

    case "state.changed": {
      return `${text(payload.path)}: ${text(payload.previous)} → ${text(payload.current)}`;
    }

    case "network.request.started": {
      return `${text(payload.method)} ${text(payload.url)}`;
    }

    case "network.request.completed": {
      return `${text(payload.method)} ${text(payload.url)} → ${text(payload.status)} (${text(payload.durationMs)}ms)`;
    }

    case "network.request.failed": {
      const status = text(payload.status);
      const message = text(payload.message);
      const detail = status ? ` with ${status}` : message ? `: ${message}` : "";

      return `${text(payload.method)} ${text(payload.url)} failed${detail}`;
    }

    case "component.mounted": {
      return `${text(payload.type ?? payload.componentId)} mounted`;
    }

    case "component.unmounted": {
      return `${text(payload.componentId)} unmounted`;
    }

    case "error.uncaught": {
      return `${text(payload.componentId)}: ${text(payload.message)}`.replace(
        /^: /u,
        "",
      );
    }

    case "error.console": {
      return `console.${text(payload.level)}: ${text(payload.message)}`;
    }

    case "navigation.committed": {
      return `${text(payload.from)} → ${text(payload.to)}`;
    }

    case "navigation.failed": {
      return `failed to load ${text(payload.url)} (${text(payload.code)})`;
    }

    case "human.feedback": {
      return `${text(payload.target)}: ${text(payload.note)}`;
    }

    case "signal.raised": {
      return `${text(payload.rule ?? payload.signalId)} (${text(payload.severity)})`;
    }

    case "cdp.detached": {
      return `CDP detached: ${text(payload.reason)}`;
    }

    default: {
      return event.type;
    }
  }
}

export function summarizeEvent(event: EventEnvelope) {
  const summary = trim(summaryOf(event).trim());

  return {
    seq: event.seq,
    t: event.t,
    type: event.type,
    traceId: event.traceId,
    summary: summary || event.type,
  };
}
