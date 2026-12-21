import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { analyzeSource } from "../src/analysis/index.js";
import { resolveConfig } from "../src/config/index.js";
import { main, parseArgv } from "../src/cli/index.js";
import { analyzePaths } from "../src/scan/index.js";
import { DEFAULT_WEIGHTS } from "../src/model/index.js";

const opts = {
  weights: DEFAULT_WEIGHTS,
  baselines: {
    jsxDepth: 1,
    components: 1,
    imports: 3,
    maxFunctionLength: 20,
    maxProps: 3,
    functions: 1,
  },
  countLogical: true,
  countNullish: true,
  hookPattern: "^use[A-Z]",
};

function analyze(code, filename = "Fixture.jsx") {
  return analyzeSource(code, filename, opts);
}

test("cognitive complexity matches Sonar control-flow examples", () => {
  assert.equal(analyze("function foo() { if (a) {} }").metrics.cognitive, 1);
  assert.equal(analyze("function foo() { if (a) {} else if (b) {} else {} }").metrics.cognitive, 3);
  assert.equal(analyze("function foo() { if (a) { if (b) { if (c) {} } } }").metrics.cognitive, 6);
  assert.equal(analyze("function foo() { if (a && b && c || d || e && f) {} }").metrics.cognitive, 4);
  assert.equal(analyze("function foo() { try {} catch (e) { if (a) {} } }").metrics.cognitive, 3);
  assert.equal(analyze("function foo() { bar(() => { if (a) {} }); }").metrics.cognitive, 2);
  assert.equal(analyze("function foo(n) { if (n) return foo(n - 1); }").metrics.cognitive, 2);
  assert.equal(analyze("function foo() { switch (n) { case 1: break; default: break; } }").metrics.cognitive, 1);
});

test("cyclomatic complexity counts decisions, not a per-function base", () => {
  const result = analyze("function foo() { if (a && b) {} else if (c) {} while (d) {} }");
  assert.equal(result.metrics.cyclomatic, 4);
  assert.equal(result.metrics.maxCyclomatic, 5);
});

test("JSX depth, hooks, and conditional renders are independent of cognitive nesting", () => {
  const result = analyze(`
    import React, { useState, useEffect, useMemo } from "react";
    export function Dashboard({ user, onSave }) {
      const [open, setOpen] = useState(false);
      const label = useMemo(() => user.name, [user]);
      useEffect(() => {
        if (open) setOpen(false);
      }, [open, label]);
      React.useLayoutEffect(() => {}, []);
      useThing();
      return (
        <main>
          <section>
            <article>{open && <span>{label}</span>}</article>
          </section>
          <button onClick={() => onSave(open)}>Save</button>
        </main>
      );
    }
  `);
  assert.equal(result.metrics.jsxDepth, 4);
  assert.equal(result.metrics.jsxElements, 5);
  assert.equal(result.metrics.hooks, 5);
  assert.equal(result.metrics.effects, 2);
  assert.equal(result.metrics.stateHooks, 1);
  assert.equal(result.metrics.memoHooks, 1);
  assert.equal(result.metrics.customHooks, 1);
  assert.equal(result.metrics.effectDeps, 2);
  assert.equal(result.metrics.inlineHandlers, 1);
  assert.equal(result.metrics.conditionals, 1);
  assert.equal(result.metrics.components, 1);
  assert.equal(result.react, true);
  assert.equal(result.metrics.cognitive, 3);
});

test("a complex component scores above a simple one", () => {
  const simple = analyze(`
    export function Button({ label }) {
      return <button>{label}</button>;
    }
  `);
  const complex = analyze(`
    import { useEffect, useState } from "react";
    export function Dashboard({ user, items, onSave, theme }) {
      const [open, setOpen] = useState(false);
      const [tab, setTab] = useState("home");
      const [query, setQuery] = useState("");
      useEffect(() => {
        if (user && items.length) {
          if (tab === "home") setOpen(true);
        }
      }, [user, items, tab]);
      useEffect(() => {
        if (query) setTab(query);
      });
      function Row() {
        return <li>{query}</li>;
      }
      return (
        <main>
          <section>
            <article>
              <div>
                <ul>
                  {items.map((item) => item.active ? <Row key={item.id} /> : null)}
                </ul>
              </div>
            </article>
          </section>
          <button onClick={() => onSave(open)}>Save</button>
          <button onClick={() => setTab("home")}>Home</button>
        </main>
      );
    }
  `);
  assert.ok(complex.score > simple.score);
  assert.ok(complex.metrics.nestedComponents >= 1);
  assert.ok(complex.metrics.effectsWithoutDeps >= 1);
});

test("unknown weights are rejected with a suggestion", async () => {
  await assert.rejects(
    () => resolveConfig({ cli: { weights: { cognative: 2 } }, paths: [], cwd: process.cwd() }),
    /cognitive/,
  );
});

test("CLI weight overrides merge into defaults", async () => {
  const config = await resolveConfig({
    cli: { weights: { jsxDepth: 9 } },
    paths: [],
    cwd: process.cwd(),
  });
  assert.equal(config.weights.jsxDepth, 9);
  assert.equal(config.weights.cognitive, DEFAULT_WEIGHTS.cognitive);
});

test("scan ranks react files and skips noise", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "react-complexity-"));
  await mkdir(path.join(root, "src"));
  await mkdir(path.join(root, "node_modules", "pkg"), { recursive: true });
  await writeFile(path.join(root, "src", "Simple.jsx"), "export function Simple() { return <button>ok</button>; }\n");
  await writeFile(
    path.join(root, "src", "Busy.jsx"),
    `import { useEffect, useState } from "react";
    export function Busy({ value }) {
      const [n, setN] = useState(0);
      useEffect(() => { if (value) setN(value); }, [value]);
      if (n > 1) return <strong>{n}</strong>;
      return <div><span>{n}</span></div>;
    }`,
  );
  await writeFile(path.join(root, "src", "plain.js"), "export const n = 1;\n");
  await writeFile(path.join(root, "src", "Busy.test.jsx"), "export function T() { return <div/>; }\n");
  await writeFile(
    path.join(root, "node_modules", "pkg", "Huge.jsx"),
    "export function Huge() { return <div><div><div><div/></div></div></div>; }\n",
  );
  const config = await resolveConfig({ cwd: root, paths: [root] });
  const analyzed = await analyzePaths([root], config);
  const files = analyzed.results.map((item) => path.basename(item.file));
  assert.ok(files.includes("Busy.jsx"));
  assert.ok(files.includes("Simple.jsx"));
  assert.equal(files.includes("plain.js"), false);
  assert.equal(files.includes("Busy.test.jsx"), false);
  assert.equal(files.includes("Huge.jsx"), false);
  assert.ok(analyzed.results.find((item) => item.file.endsWith("Busy.jsx")).score >
    analyzed.results.find((item) => item.file.endsWith("Simple.jsx")).score);
});

test("CLI help and single-file explain", async () => {
  const help = await run(["--help"]);
  assert.equal(help.code, 0);
  assert.match(help.stdout, /--weight/);
  assert.match(help.stdout, /cognitive/);

  const root = await mkdtemp(path.join(tmpdir(), "react-complexity-cli-"));
  const file = path.join(root, "App.jsx");
  await writeFile(file, "export function App() { return <main><section>Hi</section></main>; }\n");
  const explained = await run([file], root);
  assert.equal(explained.code, 0);
  assert.match(explained.stdout, /jsxDepth/);
  assert.match(explained.stdout, /score/);
});

test("parenthesized logical sequences and nullish do not follow the old flatten rules", () => {
  assert.equal(analyze("const x = a && (b && c) && (d && e)").metrics.cognitive, 3);
  assert.equal(analyze("function foo() { if (a && (b || c) && d) {} }").metrics.cognitive, 3);
  assert.equal(analyze("const x = (a || b) && (c || d) && (e || f)").metrics.cognitive, 4);
  assert.equal(analyze("function foo(a, b) { return a ?? b ?? c; }").metrics.cognitive, 0);
  assert.equal(analyze("function foo(a, b) { return a ?? b ?? c; }").metrics.cyclomatic, 2);
});

test("useImperativeHandle reads the dependency argument", () => {
  const missing = analyze("function Foo() { useImperativeHandle(ref, () => ({})); return <div/>; }");
  const listed = analyze("function Foo() { useImperativeHandle(ref, () => ({}), [a, b]); return <div/>; }");
  assert.equal(missing.metrics.effectsWithoutDeps, 1);
  assert.equal(listed.metrics.effectDeps, 2);
  assert.equal(listed.metrics.effectsWithoutDeps, 0);
});

test("parent-relative imports cost more than local or package imports", () => {
  const body = "export function App() { return <div/>; }";
  const local = analyze(`import { A } from "./helper";\n${body}`);
  const pkg = analyze(`import { A } from "react";\n${body}`);
  const deep = analyze(`import { A } from "../../../../Component";\n${body}`);
  const many = analyze(`import { A, B, C, type D } from "../../../pkg";\n${body}`);
  assert.equal(local.metrics.imports, 1);
  assert.equal(pkg.metrics.imports, 1);
  assert.equal(deep.metrics.imports, 1);
  assert.equal(local.metrics.importHops, 0);
  assert.equal(pkg.metrics.importHops, 0);
  assert.equal(deep.metrics.importHops, 4);
  assert.equal(many.metrics.imports, 3);
  assert.equal(many.metrics.importHops, 3);
  assert.equal(many.metricSources.importHops.length, 1);
  assert.equal(many.metricSources.importHops[0].value, 3);
  assert.ok(deep.score > local.score);
  assert.equal(local.score, pkg.score);
  assert.equal(analyze(`import type { A } from "../../../../types";\n${body}`).metrics.importHops, 0);
  assert.equal(analyze(`import { type A } from "../../types";\n${body}`).metrics.importHops, 0);
  assert.equal(analyze(`export { A } from "../../a";\nexport * from "../b";\nexport type { T } from "../../../../t";\n${body}`).metrics.importHops, 3);
  assert.equal(analyze(`export function App() { return import("../../lazy.js?raw#x"); }`).metrics.importHops, 2);
  assert.equal(analyze(`const x = require("../../data");\nconst y = require(\`../\${name}\`);\nconst z = require("react");\n${body}`).metrics.importHops, 2);
  assert.equal(analyze(`import x from "..\\\\..\\\\win";\n${body}`).metrics.importHops, 2);
  assert.equal(analyze(`import x from "./foo/../../bar";\n${body}`).metrics.importHops, 2);
  const wrapped = analyze(`import {\n  A\n} from "../../../a";\n${body}`);
  assert.equal(wrapped.metricSources.importHops[0].location.start.line, 3);
  assert.match(wrapped.metricSources.importHops[0].evidence, /from "\.\.\/\.\.\/\.\.\/a"/);
});

test("type imports and nested JSX helpers are not treated as component weight", () => {
  const typed = analyze("import type { A, B, C, D, E } from 'react';\nexport function Button() { return <i/>; }\n");
  assert.equal(typed.metrics.imports, 0);
  const helper = analyze("export function setup(items) { return items.map((item) => <li>{item}</li>); }\n");
  assert.equal(helper.metrics.components, 0);
  const wrapped = analyze("export default connect(mapState)(function Button() { return <div/>; });\n");
  assert.deepEqual(wrapped.components, ["Button"]);
});

test("each extra component is charged and named; a non-JSX helper is not", () => {
  const pair = "export function Button() { return <button/>; }\nexport function Icon() { return <i/>; }";
  const one = analyze("export function Button() { return <button/>; }");
  const helper = analyze("function label(text) { return text; }\nexport function Button() { return <button>{label('Hi')}</button>; }");
  const two = analyze(pair);
  const three = analyze("export function Button() { return <button/>; }\nexport function Icon() { return <i/>; }\nexport function Badge() { return <b/>; }");
  assert.equal(one.metrics.components, 1);
  assert.equal(one.breakdown.components.points, 0);
  assert.equal(one.findings.filter((item) => item.metric === "components").length, 0);
  assert.equal(helper.metrics.components, 1);
  assert.equal(helper.breakdown.components.points, 0);
  assert.equal(two.metrics.components, 2);
  assert.equal(two.breakdown.components.points, DEFAULT_WEIGHTS.components);
  assert.equal(three.breakdown.components.points, DEFAULT_WEIGHTS.components * 2);
  assert.match(two.notes.join("\n"), /2 components in one file: Button, Icon/);
  assert.equal(two.findings.filter((item) => item.metric === "components").length, 2);
  const icon = two.findings.find((item) => item.message.includes("Icon shares this file with Button"));
  assert.equal(icon.location.start.line, 2);
  assert.match(icon.evidence, /function Icon/);
  assert.match(icon.suggestion, /own file/);
  const quiet = analyzeSource(pair, "Fixture.jsx", { ...opts, noteThresholds: { components: 3 } });
  assert.equal(quiet.breakdown.components.points, DEFAULT_WEIGHTS.components);
  assert.equal(quiet.findings.filter((item) => item.metric === "components").length, 0);
  assert.equal(quiet.notes.some((note) => note.includes("components in one file")), false);
});

test("comment-only lines are excluded from sloc", () => {
  const result = analyze("export function A() {\n  /* a */ /* b */\n  return <b/>;\n}\n");
  assert.equal(result.metrics.sloc, 3);
});

test("component mode keeps parent-relative imports on the module row", async () => {
  const { analyzeComponents } = await import("../src/analysis/index.js");
  const units = analyzeComponents(
    `import { A } from "../../a";\nexport function App() { return <i/>; }\n`,
    "App.jsx",
    opts,
  );
  const app = units.find((item) => item.name === "App");
  const module = units.find((item) => item.kind === "module");
  assert.equal(app.metrics.importHops, 0);
  assert.equal(module.metrics.importHops, 2);
});

test("component rows name sibling components without charging them", async () => {
  const { analyzeComponents } = await import("../src/analysis/index.js");
  const units = analyzeComponents(
    "export function Button() { return <button/>; }\nexport function Icon() { return <i/>; }\n",
    "Mix.jsx",
    opts,
  );
  const button = units.find((item) => item.name === "Button");
  assert.equal(button.metrics.components, 1);
  assert.equal(button.breakdown.components.points, 0);
  assert.match(button.notes.join("\n"), /shares this file with Icon/);
  assert.equal(button.findings.filter((item) => item.metric === "components").length, 0);
});

test("component mode keeps module-level complexity", async () => {
  const { analyzeComponents } = await import("../src/analysis/index.js");
  const units = analyzeComponents(
    `function heavy(x) { if (x && y) return x; }\nexport function Tiny() { return <i/>; }\n`,
    "Mix.jsx",
    opts,
  );
  assert.ok(units.some((item) => item.name === "(module)" && item.metrics.cognitive > 0));
  assert.ok(units.some((item) => item.name === "Tiny"));
});

test("gitignore negation, nested rules, and case", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "react-complexity-ignore-"));
  await mkdir(path.join(root, "src", "nested"), { recursive: true });
  await writeFile(path.join(root, ".gitignore"), "*\n!*/\n!*.jsx\n");
  await writeFile(path.join(root, "src", ".gitignore"), "*.jsx\n!Keep.jsx\n");
  await writeFile(path.join(root, "src", "Keep.jsx"), "export function Keep() { return <b/>; }\n");
  await writeFile(path.join(root, "src", "Drop.jsx"), "export function Drop() { return <b/>; }\n");
  await writeFile(path.join(root, "src", "nested", "Deep.jsx"), "export function Deep() { return <b/>; }\n");
  await writeFile(path.join(root, "Button.jsx"), "export function Button() { return <b/>; }\n");
  const config = await resolveConfig({ cwd: root, paths: [root] });
  const analyzed = await analyzePaths([root], config);
  const names = analyzed.results.map((item) => path.basename(item.file)).sort();
  assert.deepEqual(names, ["Button.jsx", "Keep.jsx"]);
});

test("analyze accepts a path string", async () => {
  const { analyze } = await import("../src/index.js");
  const root = await mkdtemp(path.join(tmpdir(), "react-complexity-api-"));
  await writeFile(path.join(root, "A.jsx"), "export function A() { return <b/>; }\n");
  const result = await analyze(root, { cwd: root, top: 0 });
  assert.equal(result.shown.length, 1);
});

test("parseArgv accepts repeated weights", () => {
  const parsed = parseArgv(["src", "--weight", "cognitive=2", "--weight=jsxDepth=4", "--top", "5"]);
  assert.deepEqual(parsed.positionals, ["src"]);
  assert.deepEqual(parsed.weight, ["cognitive=2", "jsxDepth=4"]);
  assert.equal(parsed.top, 5);
});

async function run(args, cwd = process.cwd()) {
  let stdout = "";
  let stderr = "";
  const code = await main(args, {
    cwd,
    stdout: { write: (chunk) => { stdout += chunk; } },
    stderr: { write: (chunk) => { stderr += chunk; }, isTTY: false },
  });
  return { code, stdout, stderr };
}
