import { addCognitive, addCyclomatic, countsAsDecision } from "./metrics.js";
import { declareStatements, declarePattern } from "./scope.js";
import { VISITOR_KEYS } from "@babel/types";

export function walkIf(node, nesting, state) {
  addCognitive(state, 1 + nesting, node);
  addCyclomatic(state, 1, node);
  state.walk(node.test, nesting, state);
  state.walk(node.consequent, nesting + 1, state);
  let alt = node.alternate;
  while (alt) {
    if (alt.type === "IfStatement") {
      addCognitive(state, 1, alt);
      addCyclomatic(state, 1, alt);
      state.walk(alt.test, nesting, state);
      state.walk(alt.consequent, nesting + 1, state);
      alt = alt.alternate;
    } else {
      addCognitive(state, 1, alt);
      state.walk(alt, nesting + 1, state);
      break;
    }
  }
}

export function walkSwitch(node, nesting, state) {
  addCognitive(state, 1 + nesting, node);
  state.walk(node.discriminant, nesting, state);
  state.scopes.push(new Map());
  declareStatements((node.cases || []).flatMap((item) => item.consequent || []), state);
  for (const item of node.cases || []) {
    if (item.test) {
      addCyclomatic(state, 1, item);
      state.walk(item.test, nesting, state);
    }
    for (const stmt of item.consequent || []) state.walk(stmt, nesting + 1, state);
  }
  state.scopes.pop();
}

export function walkTry(node, nesting, state) {
  state.walk(node.block, nesting, state);
  if (node.handler) {
    addCognitive(state, 1 + nesting, node.handler);
    addCyclomatic(state, 1, node.handler);
    state.scopes.push(new Map());
    declarePattern(node.handler.param, null, state.scopes.at(-1));
    if (node.handler.param) state.walk(node.handler.param, nesting, state);
    state.walk(node.handler.body, nesting + 1, state);
    state.scopes.pop();
  }
  if (node.finalizer) state.walk(node.finalizer, nesting, state);
}

export function walkLoop(node, nesting, state) {
  addCognitive(state, 1 + nesting, node);
  addCyclomatic(state, 1, node);
  state.scopes.push(new Map());
  declareStatements([node.init, node.left].filter(Boolean), state);
  const keys = VISITOR_KEYS[node.type] || [];
  for (const key of keys) {
    if (key === "body") continue;
    state.walkValue(node[key], nesting, state);
  }
  state.walk(node.body, nesting + 1, state);
  state.scopes.pop();
}

export function walkLogical(node, nesting, state) {
  const items = [];
  flattenLogical(node, items, true);
  let lastOp = null;
  for (const item of items) {
    if (item.op) {
      if (item.op !== lastOp) {
        if (item.op !== "??") addCognitive(state, 1 + nesting, item.node);
        lastOp = item.op;
      }
      if (countsAsDecision(item.op, state.options)) addCyclomatic(state, 1, item.node);
    } else {
      state.walk(item.node, nesting, state);
    }
  }
}

function flattenLogical(node, items, isRoot) {
  if (
    node &&
    node.type === "LogicalExpression" &&
    (node.operator === "&&" || node.operator === "||" || node.operator === "??") &&
    (isRoot || !node.extra?.parenthesized)
  ) {
    flattenLogical(node.left, items, false);
    items.push({ op: node.operator, node });
    flattenLogical(node.right, items, false);
    return;
  }
  items.push({ node });
}
