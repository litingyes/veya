import { SIGNAL_RULES, type Signal, type SignalRuleId } from "@veya/protocol";

export function makeSignal(
  rule: SignalRuleId,
  status: "pass" | "fail",
  index: number,
  summary: string,
  evidence: Signal["evidence"],
  detectedAt: number,
) {
  const meta = SIGNAL_RULES[rule];

  const signal: Signal = {
    id: `${rule}-${status}-${index}`,
    rule,
    severity: meta.severity,
    status,
    title: meta.title,
    summary,
    fixHint: meta.fixHint,
    detectedAt,
    evidence,
  };

  return signal;
}
