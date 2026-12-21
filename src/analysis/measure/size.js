import { addMetric, maxMetric } from "./metrics.js";

// A JSX child can switch back to JavaScript, then back to JSX inside a callback.
// The innermost span containing the first source token determines the line kind.
export function classifySpan(node, markup, state) {
  const { start, end } = node.loc;
  for (let line = start.line; line <= end.line; line++) {
    const column = state.options.columns[line];
    if (column == null || (line === start.line && column < start.column) ||
        (line === end.line && column >= end.column)) continue;
    if (markup) state.markup.add(line);
    else state.markup.delete(line);
  }
}

export function measureLines(root, state) {
  const excluded = new Set();
  for (const node of state.skipNodes || []) {
    for (let i = node.loc.start.line; i <= node.loc.end.line; i++) excluded.add(i);
  }
  const start = root.loc.start.line;
  const prefix = [0];
  let jsx = 0;
  let logic = 0;
  for (let line = start; line <= root.loc.end.line; line++) {
    if (!excluded.has(line) && state.options.columns[line] != null &&
        logic + jsx < (state.options.remainingSloc ?? Infinity)) {
      if (state.markup.has(line)) jsx++;
      else logic++;
    }
    prefix.push(logic + jsx * 0.25);
  }
  if (jsx) addMetric(state, "jsxSloc", jsx, root);
  if (logic) addMetric(state, "logicSloc", logic, root);
  for (const fn of state.functions) {
    const length = prefix[fn.loc.end.line - start + 1] - prefix[fn.loc.start.line - start];
    maxMetric(state, "maxEffectiveLength", length, fn);
  }
}
