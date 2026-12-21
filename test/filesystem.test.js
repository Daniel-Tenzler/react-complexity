import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { main } from "../src/cli/index.js";
import { defaults, findConfigFile, resolveConfig } from "../src/config/index.js";
import { collectFiles } from "../src/scan/index.js";

async function workspace(t) {
  const root = await mkdtemp(path.join(tmpdir(), "rcx-fs-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

test("directory links cannot add outside sources or supply a scan target config", async (t) => {
  const cwd = await workspace(t);
  const outside = path.join(cwd, "outside");
  const src = path.join(cwd, "src");
  const link = path.join(src, "linked");
  await mkdir(src);
  await mkdir(outside);
  await mkdir(path.join(cwd, ".git"));
  await writeFile(path.join(outside, "Other.jsx"), "export default <div/>;");
  await writeFile(path.join(outside, "react-complexity.config.json"), "{}");
  await writeFile(path.join(src, "App.jsx"), "export default <main/>;");
  await symlink(outside, link, process.platform === "win32" ? "junction" : "dir");
  assert.equal(findConfigFile(cwd, [link]), null);
  const { files } = await collectFiles([src, link], { ...defaults(), cwd });
  assert.deepEqual(files, [path.join(src, "App.jsx")]);
});

test("--init creates discoverable JSON and executable configs are never loaded", async (t) => {
  const cwd = await workspace(t);
  const output = { write() {} };
  const io = { cwd, stdout: output, stderr: output };
  for (const ext of ["js", "mjs", "cjs"]) {
    const configPath = `react-complexity.config.${ext}`;
    const file = path.join(cwd, configPath);
    const source = 'throw new Error("JavaScript config executed");';
    await writeFile(file, source);
    await assert.rejects(resolveConfig({ cwd, configPath }), /Only JSON/);
    assert.equal(await main(["--init", configPath, "--force"], io), 1);
    assert.equal(await readFile(file, "utf8"), source);
  }
  assert.equal(await main(["--init"], io), 0);
  const json = path.join(cwd, "react-complexity.config.json");
  assert.ok(JSON.parse(await readFile(json, "utf8")).weights);
  assert.equal((await resolveConfig({ cwd })).configPath, json);
});

test("declaration files are skipped in directory walks but explicit files stay included", async (t) => {
  const cwd = await workspace(t);
  const src = path.join(cwd, "src");
  await mkdir(src);
  await mkdir(path.join(cwd, ".git"));
  await writeFile(path.join(cwd, ".gitignore"), "Skip.jsx\n");
  await writeFile(path.join(src, "types.d.ts"), "export type X = 1;\n");
  await writeFile(path.join(src, "App.tsx"), "export const App = () => <div/>;\n");
  const keep = path.join(cwd, "Keep.jsx");
  const skip = path.join(cwd, "Skip.jsx");
  const notes = path.join(cwd, "notes.md");
  await writeFile(keep, "export const Keep = () => <b/>;\n");
  await writeFile(skip, "export const Skip = () => <b/>;\n");
  await writeFile(notes, "notes\n");
  const config = { ...defaults(), cwd, useGitignore: false };
  assert.deepEqual((await collectFiles([src], config)).files, [path.join(src, "App.tsx")]);
  assert.deepEqual((await collectFiles([path.join(src, "types.d.ts")], config)).files, [path.join(src, "types.d.ts")]);
  const ignoring = { ...config, useGitignore: true };
  assert.deepEqual((await collectFiles([skip], ignoring)).files, [skip]);
  assert.deepEqual((await collectFiles([keep, skip, notes], ignoring)).files, [keep, notes]);
});

test("--init preserves existing content unless forced", async (t) => {
  const cwd = await workspace(t);
  const file = path.join(cwd, "config.json");
  const output = { write() {} };
  const io = { cwd, stdout: output, stderr: output };
  await writeFile(file, "original");
  assert.equal(await main(["--init=config.json"], io), 1);
  assert.equal(await readFile(file, "utf8"), "original");
  assert.equal(await main(["--init=config.json", "--force"], io), 0);
  assert.ok(JSON.parse(await readFile(file, "utf8")));
});
