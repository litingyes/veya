import { clampBudget } from "./budget.ts";
import { compileBaseline } from "./baseline.ts";
import { compileDiff } from "./diff-doc.ts";
import { type ContextCompileInput } from "./types.ts";

export function compileContext(input: ContextCompileInput) {
  const maxBytes = clampBudget(input.maxBytes);
  const since = input.since || undefined;

  if (input.base && since) {
    return compileDiff(input, input.base, since, maxBytes);
  }

  return compileBaseline(input, since, maxBytes);
}
