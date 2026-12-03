import { type ContextComponent, type Signal } from "@veya/protocol";
import { type Selection } from "./types.ts";

const severityRank = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
} as const;

export function emptySelection() {
  const selection: Selection = {
    signals: new Set(),
    outline: new Set(),
    components: new Set(),
    added: new Set(),
    changed: new Set(),
    removed: new Set(),
    state: new Set(),
    stateChanges: new Set(),
    events: new Set(),
    errors: new Set(),
    failed: new Set(),
    slow: new Set(),
    performance: false,
  };

  return selection;
}

export function failingSignals(signals: Signal[]) {
  return signals
    .filter((signal) => signal.status === "fail")
    .toSorted(
      (left, right) =>
        severityRank[left.severity] - severityRank[right.severity] ||
        left.rule.localeCompare(right.rule) ||
        left.id.localeCompare(right.id),
    );
}

export function isProblem(component: ContextComponent) {
  return (
    component.dataStatus === "error" ||
    component.dataStatus === "loading" ||
    component.loading === true ||
    component.disabled === true ||
    !component.visible ||
    component.source === null
  );
}

export function isInteractive(component: ContextComponent) {
  return component.role === "primary-action" || component.role === "navigation";
}

const priorityOutlineRoles = new Set([
  "banner",
  "button",
  "checkbox",
  "combobox",
  "contentinfo",
  "form",
  "heading",
  "link",
  "main",
  "menuitem",
  "navigation",
  "radio",
  "region",
  "searchbox",
  "switch",
  "tab",
  "textbox",
]);

export function isOutlinePriority(role: string) {
  return priorityOutlineRoles.has(role);
}
