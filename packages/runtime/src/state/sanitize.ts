import { type JsonValue } from "@veya/protocol";

const convert: (value: unknown, seen: WeakSet<object>) => JsonValue = (
  value,
  seen,
) => {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === "string" || typeof value === "boolean") {
    return value;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value === "function" || typeof value === "symbol") {
    return null;
  }

  if (typeof value === "bigint") {
    return value.toString();
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (value instanceof Map) {
    return [...value.entries()].map(([key, entry]) => [
      convert(key, seen),
      convert(entry, seen),
    ]);
  }

  if (value instanceof Set) {
    return [...value.values()].map((entry) => convert(entry, seen));
  }

  if (Array.isArray(value)) {
    if (seen.has(value)) {
      return "[circular]";
    }

    seen.add(value);

    const items = value.map((item) => convert(item, seen));

    seen.delete(value);

    return items;
  }

  if (typeof value === "object") {
    if (seen.has(value)) {
      return "[circular]";
    }

    seen.add(value);

    const record: Record<string, JsonValue> = {};

    for (const [key, entry] of Object.entries(value)) {
      record[key] = convert(entry, seen);
    }

    seen.delete(value);

    return record;
  }

  return null;
};

export const toJsonValue: (value: unknown) => JsonValue = (value) =>
  convert(value, new WeakSet<object>());
