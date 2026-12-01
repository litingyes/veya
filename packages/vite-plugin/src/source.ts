import { generate } from "@babel/generator";
import { parse } from "@babel/parser";
import traverse from "@babel/traverse";
import * as t from "@babel/types";

function relativeFile(file: string, root: string) {
  const normalized = file.split("?")[0] ?? file;

  return normalized.startsWith(root)
    ? normalized.slice(root.length + 1)
    : normalized.split("/").slice(-2).join("/");
}

export function annotateJsx(code: string, id: string) {
  if (!id.endsWith(".tsx") && !id.endsWith(".jsx")) {
    return null;
  }

  const root = process.cwd();

  if (id.includes("/node_modules/") || !code.includes("<")) {
    return null;
  }

  if (!id.startsWith(root)) {
    return null;
  }

  const file = relativeFile(id, root);

  const ast = parse(code, {
    sourceType: "module",
    plugins: ["typescript", "jsx"],
    sourceFilename: file,
  });

  let changed = false;

  traverse(ast, {
    JSXOpeningElement(path) {
      const name = path.node.name;

      if (!t.isJSXIdentifier(name) || !/^[a-z]/.test(name.name)) {
        return;
      }

      if (name.name === "script" || name.name === "style") {
        return;
      }

      if (
        path.node.attributes.some(
          (attribute) =>
            t.isJSXAttribute(attribute) &&
            t.isJSXIdentifier(attribute.name) &&
            attribute.name.name === "data-veya-loc",
        )
      ) {
        return;
      }

      const start = path.node.loc?.start;
      const line = start?.line ?? 1;
      const column = (start?.column ?? 0) + 1;

      const declarations: t.JSXAttribute[] = [
        t.jsxAttribute(
          t.jsxIdentifier("data-veya-loc"),
          t.stringLiteral(`${file}:${line}:${column}`),
        ),
      ];

      const owner = path.getFunctionParent();
      const ownerNode = owner?.node;

      if (ownerNode?.type === "FunctionDeclaration" && ownerNode.id) {
        declarations.push(
          t.jsxAttribute(
            t.jsxIdentifier("data-veya-comp"),
            t.stringLiteral(ownerNode.id.name),
          ),
        );
      } else {
        const declarator = owner?.parentPath;

        if (
          declarator?.isVariableDeclarator() &&
          t.isIdentifier(declarator.node.id)
        ) {
          declarations.push(
            t.jsxAttribute(
              t.jsxIdentifier("data-veya-comp"),
              t.stringLiteral(declarator.node.id.name),
            ),
          );
        }
      }

      path.node.attributes.unshift(...declarations);

      changed = true;
    },
  });

  if (!changed) {
    return null;
  }

  const output = generate(
    ast,
    { sourceMaps: true, sourceFileName: file },
    code,
  );

  const map = output.map
    ? JSON.stringify({ ...output.map, sources: [file] })
    : null;

  return { code: output.code, map };
}
