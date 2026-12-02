import {
  type ContextComponent,
  type JsonObject,
  type JsonValue,
} from "@veya/protocol";

export interface StateChange {
  path: string;
  previous: JsonValue;
  current: JsonValue;
}

function isObject(value: JsonValue): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function same(left: JsonValue, right: JsonValue): boolean {
  if (left === right) {
    return true;
  }

  if (Array.isArray(left) && Array.isArray(right)) {
    return (
      left.length === right.length &&
      left.every((value, index) => same(value, right[index] ?? null))
    );
  }

  if (isObject(left) && isObject(right)) {
    const keys = Object.keys(left);

    return (
      keys.length === Object.keys(right).length &&
      keys.every(
        (key) =>
          Object.hasOwn(right, key) &&
          same(left[key] ?? null, right[key] ?? null),
      )
    );
  }

  return false;
}

function walk(
  path: string,
  previous: JsonValue,
  current: JsonValue,
  changes: StateChange[],
) {
  if (same(previous, current)) {
    return;
  }

  if (isObject(previous) && isObject(current)) {
    const keys = [
      ...new Set([...Object.keys(previous), ...Object.keys(current)]),
    ].toSorted((left, right) => left.localeCompare(right));

    for (const key of keys) {
      const nextPath = path ? `${path}.${key}` : key;

      if (!Object.hasOwn(previous, key)) {
        changes.push({
          path: nextPath,
          previous: null,
          current: current[key] ?? null,
        });

        continue;
      }

      if (!Object.hasOwn(current, key)) {
        changes.push({
          path: nextPath,
          previous: previous[key] ?? null,
          current: null,
        });

        continue;
      }

      walk(nextPath, previous[key] ?? null, current[key] ?? null, changes);
    }

    return;
  }

  changes.push({ path, previous, current });
}

export function diffState(base: JsonObject, current: JsonObject) {
  const changes: StateChange[] = [];

  walk("", base, current, changes);

  return changes.toSorted((left, right) => left.path.localeCompare(right.path));
}

function sameComponent(left: ContextComponent, right: ContextComponent) {
  return JSON.stringify(left) === JSON.stringify(right);
}

export function diffComponents(
  base: ContextComponent[],
  current: ContextComponent[],
) {
  const before = new Map(base.map((component) => [component.id, component]));
  const after = new Map(current.map((component) => [component.id, component]));

  const added = current
    .filter((component) => !before.has(component.id))
    .toSorted((left, right) => left.id.localeCompare(right.id));

  const changed = current
    .filter((component) => {
      const previous = before.get(component.id);

      return previous ? !sameComponent(previous, component) : false;
    })
    .toSorted((left, right) => left.id.localeCompare(right.id));

  const removed = base
    .filter((component) => !after.has(component.id))
    .map((component) => component.id)
    .toSorted((left, right) => left.localeCompare(right));

  return { added, changed, removed };
}
