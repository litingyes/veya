import { type JsonObject, type JsonValue } from "@veya/protocol";
import { toJsonValue } from "./sanitize.ts";

export interface StateChange {
  id: string;
  path: string;
  previous: JsonValue;
  current: JsonValue;
}

const isRecord = (value: unknown): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function createState(options: {
  onChange: (change: StateChange) => void;
}) {
  const values: Record<string, JsonValue> = {};

  const set = (id: string, value: unknown) => {
    const current = toJsonValue(value);
    const previous = values[id];

    values[id] = current;

    if (!isRecord(current) || !isRecord(previous)) {
      options.onChange({ id, path: id, previous: previous ?? null, current });

      return;
    }

    const keys = new Set([...Object.keys(previous), ...Object.keys(current)]);

    for (const key of keys) {
      const before = previous[key] ?? null;
      const after = current[key] ?? null;

      if (JSON.stringify(before) !== JSON.stringify(after)) {
        options.onChange({
          id,
          path: `${id}.${key}`,
          previous: before,
          current: after,
        });
      }
    }
  };

  const get = (path: string) => {
    const [id, ...rest] = path.split(".");

    if (!id) {
      return null;
    }

    if (rest.length === 0) {
      return values[id] ?? null;
    }

    return rest.reduce<JsonValue>((value, key) => {
      if (!isRecord(value)) {
        return null;
      }

      return value[key] ?? null;
    }, values[id] ?? null);
  };

  return { set, get, all: () => ({ ...values }) };
}

export type RuntimeState = ReturnType<typeof createState>;
