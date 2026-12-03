import { type OutlineNode, type Snapshot } from "@veya/protocol";
import { type SurveyDocument } from "@veya/protocol/survey";
import { capabilitiesOf } from "@veya/context";

const landmarkRoles = new Set([
  "article",
  "banner",
  "complementary",
  "contentinfo",
  "dialog",
  "form",
  "main",
  "navigation",
  "region",
  "search",
]);

const controlRoles = new Set([
  "button",
  "checkbox",
  "combobox",
  "link",
  "listbox",
  "menuitem",
  "option",
  "radio",
  "searchbox",
  "slider",
  "spinbutton",
  "switch",
  "tab",
  "textbox",
]);

function itemOf(node: OutlineNode) {
  return {
    ref: node.ref,
    role: node.role,
    selector: node.selector,
    tag: node.tag,
    ...(node.name ? { name: node.name } : {}),
    ...(node.href ? { href: node.href } : {}),
    ...(node.state?.disabled ? { disabled: true } : {}),
  };
}

function headingOf(node: OutlineNode) {
  const match = /^h([1-6])$/u.exec(node.tag);

  return {
    ...itemOf(node),
    level: match?.[1] ? Number(match[1]) : 2,
  };
}

export function buildSurvey(input: {
  sessionId: string;
  snapshot: Snapshot;
  title?: string;
}) {
  const outline = input.snapshot.outline ?? [];
  const capabilities = capabilitiesOf(input.snapshot);

  const landmarks = outline.filter((node) => landmarkRoles.has(node.role));
  const controls = outline.filter((node) => controlRoles.has(node.role));
  const links = outline.filter((node) => node.role === "link");
  const headings = outline.filter((node) => node.role === "heading");
  const forms = outline.filter((node) => node.role === "form");

  const notes: string[] = [];

  if (!capabilities.runtime) {
    notes.push(
      "Black-box evidence: no component tree, business state or source mapping.",
    );
  }

  if (outline.length === 0) {
    notes.push("No page outline was captured.");
  }

  if (forms.length > 0) {
    notes.push(
      "Controls are listed flat; form ownership is not inferred in v1.",
    );
  }

  const survey: SurveyDocument = {
    sessionId: input.sessionId,
    url: input.snapshot.url,
    route: input.snapshot.route,
    ...(input.title ? { title: input.title } : {}),
    viewport: input.snapshot.viewport,
    channel: input.snapshot.channel,
    capabilities,
    landmarks: landmarks.map(itemOf),
    controls: controls.map(itemOf),
    links: links.map(itemOf),
    headings: headings.map(headingOf),
    forms: forms.map(itemOf),
    counts: {
      elements: outline.length,
      landmarks: landmarks.length,
      controls: controls.length,
      links: links.length,
      headings: headings.length,
      forms: forms.length,
    },
    notes,
  };

  return survey;
}
