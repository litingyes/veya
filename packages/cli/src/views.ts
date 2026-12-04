import { type CapabilityManifest } from "@veya/protocol/capabilities";
import { type SurveyDocument } from "@veya/protocol/survey";
import {
  type ContextDocument,
  type ScenarioReport,
  type Signal,
} from "@veya/protocol";
import { type Discovery } from "./discovery.ts";

export function briefLines(context: ContextDocument) {
  const failing = context.signals.filter((signal) => signal.status === "fail");
  const components = context.baseline ? context.components.length : 0;
  const outline = context.baseline ? (context.outline?.length ?? 0) : 0;

  const lines = [
    `${context.page.mode} · ${context.capabilities.evidence} · ${context.page.route}${context.page.title ? ` — ${context.page.title}` : ""}`,
    `budget   ${context.budget.usedBytes} / ${context.budget.maxBytes} bytes${context.budget.truncated ? " (truncated)" : ""}`,
    `signals  ${failing.length} failing`,
    `page     ${outline} outline · ${components} components`,
  ];

  for (const signal of failing) {
    lines.push(`  ${signal.rule} ${signal.severity} — ${signal.summary}`);
  }

  return lines;
}

export function surveyLines(survey: SurveyDocument) {
  const lines = [
    `${survey.route}${survey.title ? ` — ${survey.title}` : ""} · ${survey.capabilities.evidence}`,
    `counts  ${survey.counts.elements} elements · ${survey.counts.landmarks} landmarks · ${survey.counts.controls} controls · ${survey.counts.links} links · ${survey.counts.headings} headings · ${survey.counts.forms} forms`,
  ];

  if (survey.controls.length > 0) {
    lines.push("controls:");
  }

  for (const control of survey.controls.slice(0, 20)) {
    lines.push(
      `  ${control.role}${control.name ? ` "${control.name}"` : ""}  ${control.selector}`,
    );
  }

  for (const note of survey.notes) {
    lines.push(`note    ${note}`);
  }

  return lines;
}

export function failingSignals(signals: Signal[]) {
  return signals.filter((signal) => signal.status === "fail");
}

export function capabilityLines(
  capabilities: CapabilityManifest,
  discovery: Discovery,
) {
  return [
    `${capabilities.app.name} ${capabilities.app.version} · protocol ${capabilities.protocol}`,
    `hub      ${discovery.hubUrl}`,
    `mcp      ${discovery.mcpUrl}`,
    `sessions ${capabilities.sessions}`,
    `channels cdp · runtime ${capabilities.channels.runtime}`,
    `signals  ${capabilities.signals.length} rules`,
    `limits   context ${capabilities.limits.contextBytes.default}/${capabilities.limits.contextBytes.max} · outline ${capabilities.limits.outlineElements} · perform ${capabilities.limits.performSteps} · scenarios ${capabilities.limits.scenarioSteps}`,
  ];
}

export function scenarioLines(report: ScenarioReport, hubUrl: string) {
  const lines = [
    `scenario ${report.name} · ${report.ok ? "ok" : "failed"} · ${report.steps.length} steps`,
    `session  ${report.sessionId}`,
  ];

  const failed = report.steps.find(
    (step) => step.index === report.error?.stepIndex,
  );

  if (report.error) {
    lines.push(
      `failed   step ${report.error.stepIndex ?? "?"} (${failed?.kind ?? "?"}): ${report.error.message}`,
    );
  }

  if (report.error?.missing?.length) {
    lines.push(`missing  ${report.error.missing.join(", ")}`);
  }

  for (const step of report.steps) {
    if (!step.artifactId) {
      continue;
    }

    const label = step.label ? ` ${step.label}` : "";

    lines.push(
      `shot     ${step.artifactId}${label} ${hubUrl}/v1/artifacts/${step.artifactId}`,
    );
  }

  return lines;
}
