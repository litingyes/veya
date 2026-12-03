import { VISUAL_LIMITS, visualPageSchema } from "@veya/protocol";

export const VISUAL_DEFAULT_PROPERTIES = [
  "background-color",
  "border-color",
  "border-radius",
  "border-top-width",
  "border-right-width",
  "border-bottom-width",
  "border-left-width",
  "box-shadow",
  "color",
  "font-family",
  "font-size",
  "font-weight",
  "line-height",
  "letter-spacing",
  "text-align",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "gap",
  "row-gap",
  "column-gap",
  "opacity",
  "display",
  "align-items",
  "justify-content",
  "flex-direction",
] as const;

export interface VisualProbeInput {
  targets: Array<{
    target: string;
    properties?: string[];
    compareText?: boolean;
  }>;
  maxTokens?: number;
}

export function visualProbeExpression(input: VisualProbeInput) {
  const payload = {
    targets: input.targets.map((target) => ({
      target: target.target,
      properties: target.properties ?? [...VISUAL_DEFAULT_PROPERTIES],
      compareText: target.compareText ?? false,
    })),
    maxTokens: input.maxTokens ?? VISUAL_LIMITS.maxTokens,
    maxText: VISUAL_LIMITS.maxTextLength,
  };

  return `(() => {
  const input = ${JSON.stringify(payload)};
  const resolve = (target) => {
    const selector = "[data-veya-id=" + JSON.stringify(target) + "]";
    try {
      const byId = document.querySelector(selector);
      if (byId) {
        return byId;
      }
    } catch (error) {
      void error;
    }
    try {
      return document.querySelector(target);
    } catch (error) {
      return null;
    }
  };
  const stylesOf = (element, properties) => {
    const computed = getComputedStyle(element);
    const styles = {};
    for (const property of properties) {
      styles[property] = computed.getPropertyValue(property).trim();
    }
    return styles;
  };
  const collectTokens = () => {
    const names = new Set();
    const visit = (rules) => {
      for (const rule of rules) {
        if (rule.style) {
          for (let index = 0; index < rule.style.length; index += 1) {
            const name = rule.style.item(index);
            if (name.startsWith("--")) {
              names.add(name);
            }
          }
        }
        try {
          if (rule.cssRules) {
            visit(rule.cssRules);
          }
        } catch (error) {
          void error;
        }
      }
    };
    for (const sheet of document.styleSheets) {
      try {
        visit(sheet.cssRules);
      } catch (error) {
        void error;
      }
    }
    const sorted = [...names].sort();
    const selected = sorted.slice(0, input.maxTokens);
    const computed = getComputedStyle(document.documentElement);
    const values = {};
    for (const name of selected) {
      values[name] = computed.getPropertyValue(name).trim();
    }
    return { values, truncated: sorted.length > selected.length };
  };
  document.documentElement.scrollTop = 0;
  if (document.body) {
    document.body.scrollTop = 0;
  }
  const tokens = collectTokens();
  const targets = input.targets.map((entry) => {
    const element = resolve(entry.target);
    if (!element) {
      return { target: entry.target, found: false, styles: {} };
    }
    const rect = element.getBoundingClientRect();
    const text =
      element instanceof HTMLElement && typeof element.innerText === "string"
        ? element.innerText
        : element.textContent;
    const component = element.closest("[data-veya-id]");
    const source = element.closest("[data-veya-loc]");
    const value = {
      target: entry.target,
      found: true,
      bounds: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      styles: stylesOf(element, entry.properties),
      componentId: component ? component.getAttribute("data-veya-id") : null,
      source: source ? source.getAttribute("data-veya-loc") : null,
    };
    if (entry.compareText) {
      value.text = String(text ?? "").replace(/\\s+/g, " ").trim().slice(0, input.maxText);
    }
    return value;
  });
  return {
    url: location.href,
    title: document.title,
    viewport: { width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio || 1 },
    tokens: tokens.values,
    tokensTruncated: tokens.truncated,
    targets,
  };
})()`;
}

export function parseVisualPage(value: unknown) {
  return visualPageSchema.parse(value);
}
