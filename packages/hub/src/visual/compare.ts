import {
  type Snapshot,
  type SourceRef,
  type VisualPage,
  type VisualReport,
  type VisualRequest,
} from "@veya/protocol";

type TargetRequest = VisualRequest["targets"][number];

type PageTarget = VisualPage["targets"][number];

type ReportTarget = VisualReport["targets"][number];

type Difference = ReportTarget["differences"][number];

const sourcePattern = /^(?<file>.+):(?<line>\d+):(?<column>\d+)$/;

function sourceOf(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const groups = sourcePattern.exec(value)?.groups;

  if (!groups?.file || !groups.line || !groups.column) {
    return null;
  }

  return {
    file: groups.file,
    line: Number(groups.line),
    column: Number(groups.column),
  } satisfies SourceRef;
}

function flatten(nodes: Snapshot["components"]) {
  const found: Snapshot["components"] = [];
  const queue = [...nodes];

  while (queue.length > 0) {
    const node = queue.shift();

    if (!node) {
      continue;
    }

    found.push(node);

    queue.push(...(node.children ?? []));
  }

  return found;
}

function componentOf(snapshot: Snapshot | null, id: string | null | undefined) {
  if (!snapshot || !id) {
    return null;
  }

  return flatten(snapshot.components).find((node) => node.id === id) ?? null;
}

function sameViewport(
  left: VisualPage["viewport"],
  right: VisualPage["viewport"],
) {
  return (
    left.width === right.width &&
    left.height === right.height &&
    left.dpr === right.dpr
  );
}

function compareTarget(
  request: TargetRequest,
  live: PageTarget | undefined,
  reference: PageTarget | undefined,
  snapshot: Snapshot | null,
  tolerancePx: number,
) {
  const liveFound = live?.found === true;
  const referenceFound = reference?.found === true;

  const component = componentOf(snapshot, live?.componentId ?? null);

  const source = sourceOf(live?.source) ?? component?.source ?? null;

  const componentId = live?.componentId ?? component?.id;

  const base = {
    target: request.target,
    ...(componentId ? { componentId } : {}),
    source,
    differences: [] as Difference[],
  };

  if (!liveFound || !referenceFound) {
    const status = !liveFound
      ? !referenceFound
        ? "missing_both"
        : "missing_live"
      : "missing_reference";

    const missing: ReportTarget = {
      ...base,
      status,
      differences: [
        {
          kind: "missing_target",
          property: "target",
          expected: referenceFound ? "present" : "missing",
          actual: liveFound ? "present" : "missing",
        },
      ],
    };

    return missing;
  }

  const differences: Difference[] = [];

  const properties = new Set([
    ...Object.keys(live.styles),
    ...Object.keys(reference.styles),
  ]);

  for (const property of properties) {
    const expected = reference.styles[property] ?? "";
    const actual = live.styles[property] ?? "";

    if (expected !== actual) {
      differences.push({ kind: "style", property, expected, actual });
    }
  }

  for (const field of ["x", "y", "width", "height"] as const) {
    const expected = reference.bounds?.[field];
    const actual = live.bounds?.[field];

    if (
      typeof expected === "number" &&
      typeof actual === "number" &&
      Math.abs(expected - actual) > tolerancePx
    ) {
      differences.push({ kind: "geometry", property: field, expected, actual });
    }
  }

  if (request.compareText) {
    const expected = reference.text ?? "";
    const actual = live.text ?? "";

    if (expected !== actual) {
      differences.push({ kind: "text", property: "text", expected, actual });
    }
  }

  const compared: ReportTarget = {
    ...base,
    status: differences.length > 0 ? "difference" : "match",
    differences,
  };

  return compared;
}

function compareTokens(live: VisualPage, reference: VisualPage) {
  const names = new Set([
    ...Object.keys(live.tokens),
    ...Object.keys(reference.tokens),
  ]);

  const changed: VisualReport["tokens"]["changed"] = [];
  const missing: string[] = [];
  const extra: string[] = [];

  for (const name of [...names].toSorted()) {
    const expected = reference.tokens[name];
    const actual = live.tokens[name];

    if (expected !== undefined && actual !== undefined) {
      if (expected !== actual) {
        changed.push({ name, expected, actual });
      }
    } else if (expected !== undefined) {
      missing.push(name);
    } else if (actual !== undefined) {
      extra.push(name);
    }
  }

  const tokens: VisualReport["tokens"] = {
    changed,
    missing,
    extra,
    truncated: live.tokensTruncated || reference.tokensTruncated,
  };

  return tokens;
}

export function compareVisual(input: {
  request: VisualRequest;
  live: VisualPage;
  reference: VisualPage;
  snapshot: Snapshot | null;
  artifacts: { live: string; reference: string };
  now: number;
}) {
  const tokens = compareTokens(input.live, input.reference);

  const base = {
    reference: input.request.reference,
    viewport: input.request.viewport,
    capturedAt: input.now,
    tokens,
  };

  if (!sameViewport(input.live.viewport, input.reference.viewport)) {
    const mismatch: VisualReport = {
      ok: false,
      ...base,
      targets: [],
      mismatches: 0,
      artifacts: input.artifacts,
      error: {
        code: "viewport_mismatch",
        message: `The live page reported ${input.live.viewport.width}×${input.live.viewport.height} at ${input.live.viewport.dpr}x; the reference reported ${input.reference.viewport.width}×${input.reference.viewport.height} at ${input.reference.viewport.dpr}x.`,
      },
    };

    return mismatch;
  }

  const targets = input.request.targets.map((target, index) =>
    compareTarget(
      target,
      input.live.targets[index],
      input.reference.targets[index],
      input.snapshot,
      input.request.tolerancePx,
    ),
  );

  const mismatches =
    targets.reduce((total, target) => total + target.differences.length, 0) +
    tokens.changed.length +
    tokens.missing.length;

  const report: VisualReport = {
    ok: mismatches === 0,
    ...base,
    targets,
    mismatches,
    artifacts: input.artifacts,
  };

  return report;
}
