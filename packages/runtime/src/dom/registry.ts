import {
  type Bounds,
  type ComponentNode,
  type ComponentRole,
} from "@veya/protocol";

export interface NodeMeta {
  id: string;
  type: string;
  purpose?: string;
  role?: ComponentRole;
}

export interface RegistryOptions {
  geometry?: (element: Element) => Bounds;
  visible?: (element: Element) => boolean;
}

const locationPattern = /^(?<file>.+):(?<line>\d+):(?<column>\d+)$/;

function parseLocation(value: string) {
  const groups = locationPattern.exec(value)?.groups;

  if (!groups?.file || !groups.line || !groups.column) {
    return null;
  }

  return {
    file: groups.file,
    line: Number(groups.line),
    column: Number(groups.column),
  };
}

export function locateSource(element: Element | null) {
  let node = element;

  while (node) {
    const value = node.getAttribute("data-veya-loc");

    if (value) {
      return parseLocation(value);
    }

    node = node.parentElement;
  }

  return null;
}

function defaultGeometry(element: Element) {
  const rect = element.getBoundingClientRect();

  return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
}

function defaultVisible(element: Element) {
  if (typeof element.checkVisibility === "function") {
    return element.checkVisibility({
      checkOpacity: true,
      checkVisibilityCSS: true,
    });
  }

  const rect = element.getBoundingClientRect();

  return rect.width > 0 && rect.height > 0;
}

export function createRegistry(options: RegistryOptions = {}) {
  const entries = new Map<string, { meta: NodeMeta; element: Element }>();
  const geometry = options.geometry ?? defaultGeometry;
  const visible = options.visible ?? defaultVisible;

  const toNode = (meta: NodeMeta, element: Element) => {
    const node: ComponentNode = {
      id: meta.id,
      type: meta.type,
      status: "mounted",
      visible: visible(element),
      source: locateSource(element),
      bounds: geometry(element),
    };

    if (meta.purpose) {
      node.purpose = meta.purpose;
    }

    if (meta.role) {
      node.role = meta.role;
    }

    const dataStatus =
      element.getAttribute("data-veya-status") ??
      element
        .querySelector("[data-veya-status]")
        ?.getAttribute("data-veya-status");

    if (
      dataStatus === "idle" ||
      dataStatus === "loading" ||
      dataStatus === "ready" ||
      dataStatus === "error"
    ) {
      node.dataStatus = dataStatus;
    }

    if (dataStatus === "loading") {
      node.loading = true;
    }

    if (element.matches("[disabled], [aria-disabled='true']")) {
      node.disabled = true;
    }

    return node;
  };

  const register = (meta: NodeMeta, element: Element) => {
    entries.set(meta.id, { meta, element });
  };

  const unregister = (id: string) => {
    entries.delete(id);
  };

  const tree = () => {
    const alive = [...entries.values()].filter(
      (entry) => entry.element.isConnected,
    );

    const nodes = new Map<Element, ComponentNode>();

    for (const entry of alive) {
      nodes.set(entry.element, toNode(entry.meta, entry.element));
    }

    const parentOf = (element: Element) => {
      let node = element.parentElement;

      while (node) {
        const parent = nodes.get(node);

        if (parent) {
          return parent;
        }

        node = node.parentElement;
      }

      return null;
    };

    const roots: ComponentNode[] = [];

    for (const entry of alive) {
      const node = nodes.get(entry.element);

      if (!node) {
        continue;
      }

      const parent = parentOf(entry.element);

      if (parent) {
        parent.children = [...(parent.children ?? []), node];
      } else {
        roots.push(node);
      }
    }

    return roots;
  };

  return {
    register,
    unregister,
    tree,
    locate: locateSource,
    size: () => entries.size,
  };
}

export type NodeRegistry = ReturnType<typeof createRegistry>;
