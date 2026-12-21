import { calleeName } from "./measure/index.js";

function methodOwner(node, ancestors) {
  if (node.type === "ClassMethod" || node.type === "ClassPrivateMethod" || ancestors.at(-2)?.type === "ClassProperty") {
    const offset = ancestors.at(-2)?.type === "ClassProperty" ? -4 : -3;
    return ancestors.at(offset)?.id?.name || ancestors.at(offset - 1)?.id?.name || "class";
  }
  if (node.type === "ObjectMethod") return ancestors.at(-3)?.id?.name;
  if (ancestors.at(-2)?.type === "ObjectProperty") return ancestors.at(-4)?.id?.name;
}

function functionLabel(node, name, ancestors) {
  const parent = ancestors.at(-2);
  if (node.type === "ClassPrivateMethod") return `#${name}`;
  if (name) return name;
  switch (parent?.type) {
    case "ExportDefaultDeclaration": return "default";
    case "AssignmentExpression": return calleeName(parent.left);
    case "ObjectProperty":
    case "ClassProperty": return parent.key.name || parent.key.value;
    case "VariableDeclarator": return parent.id.name;
    case "CallExpression":
      if (parent.arguments[0] === node && calleeName(parent.callee) === "useCallback") {
        return ancestors.at(-3)?.id?.name;
      }
  }
}

export function functionCollector(units) {
  const names = new WeakMap();
  const used = new Set();
  const counts = new Map();
  return (node, name, ancestors, context) => {
    const owner = ancestors.findLast(item => names.has(item));
    const local = functionLabel(node, name, ancestors) || "(anonymous)";
    const label = [names.get(owner), methodOwner(node, ancestors), local].filter(Boolean).join(".");
    let unique = label;
    let index = counts.get(label) || 1;
    while (used.has(unique)) unique = `${label}#${++index}`;
    counts.set(label, index);
    used.add(unique);
    names.set(node, unique);
    units.push({ node, name: unique, context });
  };
}
