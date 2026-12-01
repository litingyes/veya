import { type ComponentNode } from "@veya/protocol";

export function walkComponents(nodes: ComponentNode[]) {
  const found: ComponentNode[] = [];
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
