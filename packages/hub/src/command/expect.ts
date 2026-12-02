import { isDeepStrictEqual } from "node:util";
import {
  type EventEnvelope,
  type Expectation,
  type JsonObject,
  type JsonValue,
} from "@veya/protocol";

export function readState(state: JsonObject, path: string) {
  const segments = path.split(".");
  let value: JsonValue = state;

  for (const segment of segments) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      return null;
    }

    value = value[segment] ?? null;
  }

  return value;
}

export function evaluateExpectation(input: {
  events: EventEnvelope[];
  state: JsonObject;
  expect?: Expectation;
}) {
  const missing: string[] = [];

  if (!input.expect) {
    return { missing };
  }

  for (const type of input.expect.events ?? []) {
    if (!input.events.some((event) => event.type === type)) {
      missing.push(`event:${type}`);
    }
  }

  for (const [path, expected] of Object.entries(input.expect.state ?? {})) {
    const actual = readState(input.state, path);

    if (!isDeepStrictEqual(actual, expected)) {
      missing.push(`state:${path}`);
    }
  }

  return { missing };
}
