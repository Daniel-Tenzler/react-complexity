import { maxMetric, addMetric, finding, limit } from "./metrics.js";
import { isFunctionNode, unwrapExpression, containsJSX } from "./ast.js";

export function walkJsxElement(node, nesting, state) {
  maxMetric(state, "jsxControlDepth", state.renderDepth, node.openingElement);
  addMetric(state, "jsxElements", 1, node.openingElement);
  const depth = state.jsxDepth + 1;
  state.jsxDepth = depth;
  maxMetric(state, "jsxDepth", depth, node.openingElement);
  noteJsxDepth(node, depth, state);
  markJSX(state);

  for (const attr of node.openingElement?.attributes || []) {
    if (!attr) continue;
    if (attr.type === "JSXSpreadAttribute") addMetric(state, "spreads", 1, attr);
    if (attr.type === "JSXAttribute") noteJsxAttribute(attr, state);
  }
  for (const child of node.children || []) noteJsxChild(child, state);

  state.walk(node.openingElement, nesting, state);
  state.walk(node.closingElement, nesting, state);
  for (const child of node.children || []) state.walk(child, nesting, state);
  state.jsxDepth = depth - 1;
}

export function walkJsxFragment(node, nesting, state) {
  maxMetric(state, "jsxControlDepth", state.renderDepth, node.openingFragment);
  const depth = state.jsxDepth + 1;
  state.jsxDepth = depth;
  maxMetric(state, "jsxDepth", depth, node.openingFragment);
  noteJsxDepth(node, depth, state);
  markJSX(state);
  for (const child of node.children || []) {
    noteJsxChild(child, state);
    state.walk(child, nesting, state);
  }
  state.jsxDepth = depth - 1;
}

function noteJsxAttribute(attr, state) {
  const expr = jsxExpression(attr.value);
  if (!expr) return;
  addMetric(state, "jsxExpressions", 1, attr.value);
  if (isFunctionNode(expr)) {
    addMetric(state, "inlineHandlers", 1, attr);
    finding(state, "inlineHandlers", attr, `Inline function passed to JSX prop ${attr.name?.name || "(unknown)"}`,
      "Keep it inline if it is clear. Extract it for readability when substantial; optimize identity only when profiling or an API requires it.");
  }
  if (isConditionalRender(expr)) addMetric(state, "conditionals", 1, expr);
}

function noteJsxChild(child, state) {
  if (!child || child.type !== "JSXExpressionContainer") return;
  const expr = unwrapExpression(child.expression);
  if (!expr || expr.type === "JSXEmptyExpression") return;
  addMetric(state, "jsxExpressions", 1, child);
  if (isConditionalRender(expr)) addMetric(state, "conditionals", 1, expr);
}

function noteJsxDepth(node, depth, state) {
  if (depth === limit(state, "jsxDepth")) {
    finding(state, "jsxDepth", node.openingElement || node.openingFragment || node,
      `JSX nesting reaches ${depth} levels`,
      "Consider extracting a meaningful UI section if it improves readability; avoid splitting markup solely to reduce this number.");
  }
}

function markJSX(state) {
  const frame = state.functionStack.at(-1);
  if (frame) frame.seenJSX = true;
}

function jsxExpression(value) {
  if (!value || value.type !== "JSXExpressionContainer") return null;
  const expr = unwrapExpression(value.expression);
  if (!expr || expr.type === "JSXEmptyExpression") return null;
  return expr;
}

function isConditionalRender(expr) {
  const node = unwrapExpression(expr);
  if (!node) return false;
  if (node.type === "ConditionalExpression") return containsJSX(node);
  if (node.type === "LogicalExpression") return containsJSX(node);
  return false;
}
