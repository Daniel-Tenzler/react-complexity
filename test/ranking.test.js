import test from "node:test";
import assert from "node:assert/strict";
import { analyzeSource } from "../src/analysis/index.js";
import { defaults } from "../src/config/index.js";

function analyze(code) {
  const result = analyzeSource(code, "Example.tsx", defaults());
  assert.equal(result.parseError, null);
  return result;
}

const view = body => `function Example() {
  return <main>
${body}
  </main>;
}`;

test("nested decisions outweigh a long static layout", () => {
  const layout = analyze(view("    <section><label><input /></label></section>\n".repeat(150)));
  const algorithm = analyze(`function process(rows) {
    for (const row of rows) {
      if (!row.hidden) {
        for (const value of row.values) {
          if (value.valid && value.changed) save(value);
        }
      }
    }
  }`);
  assert.ok(algorithm.score > layout.score);
});

test("coordinated state and effects outweigh repetitive fields", () => {
  const form = analyze(view('    <Input value={value} onChange={update} />\n'.repeat(200)));
  const sync = analyze(`function Example() {
    const [value, setValue] = useState("");
    useEffect(() => { if (ready) setValue(load(id)); }, [ready, id]);
    useEffect(() => { if (value) save(value); }, [value]);
    return <Input value={value} />;
  }`);
  assert.ok(sync.score > form.score);
});

test("nested rendering costs more than equivalent static markup", () => {
  const dynamic = analyze(view("{ready && <ul>{rows.map(row => row.ok ? <li/> : null)}</ul>}"));
  assert.equal(dynamic.metrics.jsxControlDepth, 3);
  assert.ok(dynamic.score > analyze(view("<ul><li/></ul>")).score);
});

test("markup discounts stop inside callbacks and resume for returned JSX", () => {
  const result = analyze(view(`    <section>
      {/* ignored */}
      {rows.map(row => {
        if (!row.ok) return null;
        return (
          <Item value={row} />
        );
      })}
    </section>`));
  assert.equal(result.metrics.jsxSloc, 4);
  assert.equal(result.metrics.logicSloc + result.metrics.jsxSloc, result.metrics.sloc);
  assert.equal(result.metrics.maxEffectiveLength, result.metrics.sloc - 3);
  assert.ok(result.metrics.cognitive > 0);
  const total = Object.values(result.dimensions).reduce((sum, value) => sum + value, 0);
  assert.ok(Math.abs(total - result.score) < 0.03);
});

test("the largest effective function can differ from the longest physical one", () => {
  const result = analyze(view("    <input />\n".repeat(150)) +
    `\nfunction work() {\n${"  update();\n".repeat(118)}}`);
  assert.equal(result.metrics.maxEffectiveLength, 120);
  assert.equal(result.breakdown.maxFunctionLength.units, 88);
  assert.equal(result.breakdown.maxFunctionLength.points, 4.4);
  assert.ok(result.metrics.maxFunctionLength > 150);
});
