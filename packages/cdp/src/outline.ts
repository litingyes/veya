import { OUTLINE_LIMITS, outlineNodeSchema } from "@veya/protocol";

function clean(value: string | null | undefined) {
  const text = (value ?? "").replace(/\s+/g, " ").trim();
  const limit = 80;

  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}

function escapeAttribute(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function escapeIdentifier(value: string) {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    return CSS.escape(value);
  }

  return value.replace(/[^a-zA-Z0-9_-]/g, (character) => `\\${character}`);
}

function roleOf(element: Element) {
  const explicit = element.getAttribute("role")?.trim().split(/\s+/)[0];

  if (explicit) {
    return explicit;
  }

  const tag = element.tagName.toLowerCase();

  if (tag === "a") {
    return element.hasAttribute("href") ? "link" : "generic";
  }

  if (tag === "button") {
    return "button";
  }

  if (element instanceof HTMLInputElement) {
    if (element.type === "hidden") {
      return "hidden";
    }

    if (element.type === "checkbox" || element.type === "radio") {
      return element.type;
    }

    if (element.type === "range") {
      return "slider";
    }

    if (
      element.type === "button" ||
      element.type === "submit" ||
      element.type === "reset"
    ) {
      return "button";
    }

    if (element.type === "search") {
      return "searchbox";
    }

    if (element.type === "number") {
      return "spinbutton";
    }

    return "textbox";
  }

  if (element instanceof HTMLTextAreaElement) {
    return "textbox";
  }

  if (element instanceof HTMLSelectElement) {
    return element.multiple ? "listbox" : "combobox";
  }

  if (/^h[1-6]$/u.test(tag)) {
    return "heading";
  }

  const roles: Record<string, string> = {
    article: "article",
    aside: "complementary",
    blockquote: "blockquote",
    details: "group",
    dialog: "dialog",
    figcaption: "caption",
    figure: "figure",
    footer: "contentinfo",
    form: "form",
    header: "banner",
    img: "img",
    li: "listitem",
    main: "main",
    nav: "navigation",
    ol: "list",
    output: "status",
    p: "paragraph",
    pre: "pre",
    progress: "progressbar",
    section: "region",
    summary: "summary",
    table: "table",
    td: "cell",
    th: "columnheader",
    ul: "list",
  };

  return (
    roles[tag] ?? (element.getAttribute("aria-label") ? "group" : "generic")
  );
}

function nameOf(element: Element) {
  const labelledBy = element.getAttribute("aria-labelledby");

  if (labelledBy) {
    const labelled = labelledBy
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent ?? "")
      .join(" ");

    if (labelled.trim()) {
      return clean(labelled);
    }
  }

  const label = element.getAttribute("aria-label");

  if (label?.trim()) {
    return clean(label);
  }

  const alt = element.getAttribute("alt");

  if (alt?.trim()) {
    return clean(alt);
  }

  if (
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLSelectElement
  ) {
    const labels = element.labels;

    if (labels && labels.length > 0) {
      return clean(
        Array.from(labels)
          .map((entry) => entry.textContent)
          .join(" "),
      );
    }
  }

  const placeholder = element.getAttribute("placeholder");

  if (placeholder?.trim()) {
    return clean(placeholder);
  }

  const title = element.getAttribute("title");

  if (title?.trim()) {
    return clean(title);
  }

  return clean(
    element instanceof HTMLElement
      ? (element.innerText ?? element.textContent ?? "")
      : (element.textContent ?? ""),
  );
}

function textOf(element: Element) {
  return clean(
    element instanceof HTMLElement
      ? (element.innerText ?? element.textContent ?? "")
      : (element.textContent ?? ""),
  );
}

function selectorOf(element: Element) {
  const dataId = element.getAttribute("data-veya-id");

  if (dataId) {
    return `[data-veya-id="${escapeAttribute(dataId)}"]`;
  }

  if (element.id) {
    return `#${escapeIdentifier(element.id)}`;
  }

  const label = element.getAttribute("aria-label");

  if (label && label.length <= 40) {
    return `[aria-label="${escapeAttribute(label)}"]`;
  }

  const parts: string[] = [];
  let current: Element | null = element;

  for (let depth = 0; depth < 4 && current; depth += 1) {
    if (current === document.body) {
      break;
    }

    const tag = current.tagName.toLowerCase();
    const parent: Element | null = current.parentElement;
    let index = 1;

    if (parent) {
      for (const sibling of Array.from(parent.children)) {
        if (sibling === current) {
          break;
        }

        if (sibling.tagName === current.tagName) {
          index += 1;
        }
      }
    }

    parts.unshift(`${tag}:nth-of-type(${index})`);

    current = parent;
  }

  return parts.join(" > ") || element.tagName.toLowerCase();
}

function visible(element: Element) {
  const style = window.getComputedStyle(element);

  if (
    style.display === "none" ||
    style.visibility === "hidden" ||
    style.visibility === "collapse" ||
    Number(style.opacity) === 0
  ) {
    return false;
  }

  if (element.closest('[aria-hidden="true"]')) {
    return false;
  }

  const rect = element.getBoundingClientRect();

  return (
    rect.width > 0 || rect.height > 0 || element.getClientRects().length > 0
  );
}

function stateOf(element: Element) {
  const state: Record<string, boolean> = { visible: true };

  if (
    element.matches(":disabled") ||
    element.getAttribute("aria-disabled") === "true"
  ) {
    state.disabled = true;
  }

  if (element.matches(":checked")) {
    state.checked = true;
  }

  if (element.getAttribute("aria-expanded") === "true") {
    state.expanded = true;
  }

  if (element.getAttribute("aria-selected") === "true") {
    state.selected = true;
  }

  if (document.activeElement === element) {
    state.focused = true;
  }

  if (
    element.matches(":required") ||
    element.getAttribute("aria-required") === "true"
  ) {
    state.required = true;
  }

  if (
    (element instanceof HTMLInputElement ||
      element instanceof HTMLTextAreaElement) &&
    element.readOnly
  ) {
    state.readonly = true;
  }

  return state;
}

function outlineInPage(limit: number) {
  const interactive = new Set([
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

  const landmarks = new Set([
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

  const textBlocks = new Set([
    "blockquote",
    "caption",
    "cell",
    "columnheader",
    "label",
    "listitem",
    "paragraph",
    "pre",
    "status",
  ]);

  const skipped = new Set([
    "script",
    "style",
    "noscript",
    "template",
    "svg",
    "path",
    "meta",
    "link",
    "head",
  ]);

  const nodes: Record<string, unknown>[] = [];

  const elements = document.body
    ? Array.from(document.body.querySelectorAll("*"))
    : [];

  for (const element of elements) {
    if (nodes.length >= limit) {
      break;
    }

    const tag = element.tagName.toLowerCase();

    if (skipped.has(tag)) {
      continue;
    }

    const role = roleOf(element);

    if (role === "hidden") {
      continue;
    }

    if (
      role === "generic" &&
      !element.hasAttribute("data-veya-id") &&
      !element.hasAttribute("aria-label")
    ) {
      continue;
    }

    const keep =
      interactive.has(role) ||
      landmarks.has(role) ||
      role === "heading" ||
      textBlocks.has(role) ||
      element.hasAttribute("data-veya-id") ||
      element.hasAttribute("aria-label");

    if (!keep || !visible(element)) {
      continue;
    }

    const rect = element.getBoundingClientRect();
    const name = nameOf(element);

    const text =
      textBlocks.has(role) || role === "heading" ? textOf(element) : "";

    nodes.push({
      ref: `outline_${nodes.length + 1}`,
      tag,
      role,
      ...(name ? { name } : {}),
      ...(text ? { text } : {}),
      ...(element instanceof HTMLAnchorElement && element.href
        ? { href: element.href }
        : {}),
      selector: selectorOf(element),
      bounds: {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      },
      state: stateOf(element),
    });
  }

  return nodes;
}

const helpers = [
  clean,
  escapeAttribute,
  escapeIdentifier,
  roleOf,
  nameOf,
  textOf,
  selectorOf,
  visible,
  stateOf,
]
  .map((helper) => helper.toString())
  .join("\n");

export function outlineExpression(
  limit: number = OUTLINE_LIMITS.defaultElements,
) {
  const safe = Math.min(
    OUTLINE_LIMITS.maxElements,
    Math.max(1, Math.trunc(limit)),
  );

  return `(() => {
${helpers}
return (${outlineInPage.toString()})(${safe});
})()`;
}

export function parseOutline(value: unknown) {
  const parsed = outlineNodeSchema.array().safeParse(value);

  return parsed.success ? parsed.data : [];
}
