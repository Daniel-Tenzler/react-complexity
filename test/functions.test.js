import assert from "node:assert/strict";
import test from "node:test";
import { analyzeFunctions } from "../src/index.js";
import { defaults } from "../src/config/index.js";

const functions = source => analyzeFunctions(source, "example.tsx", defaults());

test("function scores include descendants but isolate siblings and retain lexical bindings", () => {
  const rows = functions(`import {useEffect as effect} from "react";
function Parent(useState) {
  const child = () => { if (ready) effect(cleanup, []); };
  const other = () => useState();
  return <div />;
}`);
  assert.deepEqual(rows.map(row => row.name), ["Parent", "Parent.child", "Parent.other"]);
  const [parent, child, other] = rows;
  assert.equal(parent.metrics.effects, 1);
  assert.equal(child.metrics.effects, 1);
  assert.equal(child.metrics.cognitive, 1);
  assert.equal(child.metricSources.effects[0].location.start.line, 3);
  assert.equal(other.metrics.hooks, 0);
  assert.equal(other.metrics.cognitive, 0);
  assert.ok(parent.score > child.score);
});

test("methods, wrappers, default exports and same-line callbacks have distinct names", () => {
  const rows = functions(`class Widget { render() {} #update() {} }
const api = { fetch() {}, send: () => {} };
const save = useCallback(() => {}, []);
export default () => list.map(x => x).filter(x => x);`);
  assert.deepEqual(rows.map(row => row.name), [
    "Widget.render", "Widget.#update", "api.fetch", "api.send", "save",
    "default", "default.(anonymous)", "default.(anonymous)#2",
  ]);
  assert.notEqual(rows.at(-1).location.start.column, rows.at(-2).location.start.column);
});

test("no fallback file rows for valid code without functions; parse failures remain visible", () => {
  assert.deepEqual(functions("const answer = 42;"), []);
  assert.ok(functions("function broken(")[0].parseError);
});
