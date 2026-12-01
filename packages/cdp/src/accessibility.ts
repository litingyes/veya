export interface AxNode {
  role: string;
  name: string;
}

export const interactiveRoles = new Set([
  "button",
  "checkbox",
  "combobox",
  "link",
  "menuitem",
  "switch",
  "tab",
  "textbox",
]);

export function interactiveWithoutName(nodes: AxNode[]) {
  return nodes.filter(
    (node) => interactiveRoles.has(node.role) && node.name.trim() === "",
  );
}
