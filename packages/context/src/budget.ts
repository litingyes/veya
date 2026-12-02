import { CONTEXT_BUDGET } from "@veya/protocol";

export function clampBudget(value: number | undefined) {
  const requested = value ?? CONTEXT_BUDGET.default;

  if (!Number.isFinite(requested)) {
    return CONTEXT_BUDGET.default;
  }

  return Math.min(
    CONTEXT_BUDGET.max,
    Math.max(CONTEXT_BUDGET.min, Math.trunc(requested)),
  );
}

export function byteLength(value: unknown) {
  return Buffer.byteLength(JSON.stringify(value) ?? "null", "utf8");
}
