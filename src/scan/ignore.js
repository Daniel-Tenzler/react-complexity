import ignore from "ignore";
import path from "node:path";
import { existsSync } from "node:fs";
import { lstat, readFile } from "node:fs/promises";

export function ignoredPath(abs, root, isDir, base, layers) {
  const rel = toPosix(path.relative(root, abs));
  if (rel && base.ignores(isDir ? `${rel}/` : rel)) return true;
  return ignoredByLayers(abs, isDir, layers);
}

export async function loadParentGitignores(startDir) {
  const layers = [];
  for (const dir of ancestorDirs(startDir)) await addGitignore(dir, layers);
  return layers;
}

export async function addGitignore(dir, layers) {
  if (layers.some((layer) => layer.dir === dir)) return;
  const matcher = await readGitignore(dir);
  if (matcher) layers.push({ dir, matcher });
}

function ancestorDirs(startDir) {
  const dirs = [];
  let dir = startDir;
  for (let i = 0; i < 16; i++) {
    dirs.push(dir);
    if (existsSync(path.join(dir, ".git"))) break;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return dirs.reverse();
}

async function readGitignore(dir) {
  try {
    const file = path.join(dir, ".gitignore");
    if (!(await lstat(file)).isFile()) return null;
    return ignore({ ignorecase: false }).add(await readFile(file, "utf8"));
  } catch {
    return null;
  }
}

function ignoredByLayers(abs, isDir, layers) {
  let matched = null;
  for (const layer of layers) {
    const result = layerResult(layer, abs, isDir);
    if (result?.ignored || result?.unignored) matched = result;
  }
  return Boolean(matched?.ignored);
}

function layerResult(layer, abs, isDir) {
  const rel = toPosix(path.relative(layer.dir, abs));
  if (!rel || rel.startsWith("..")) return null;
  return layer.matcher.test(isDir ? `${rel}/` : rel);
}

function toPosix(value) {
  return value.split(path.sep).join("/");
}
