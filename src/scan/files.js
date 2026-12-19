import ignore from "ignore";
import { ignorePatterns } from "../config.js";
import path from "node:path";
import { lstat, readdir, readFile, realpath } from "node:fs/promises";
import { existsSync } from "node:fs";

const HARD_SKIP = new Set(["node_modules", ".git"]);

export async function collectFiles(paths, config) {
  const roots = paths.length ? paths : [config.cwd];
  const base = ignore({ ignorecase: false }).add(ignorePatterns(config));
  const files = [];
  const skipped = [];
  const seen = new Set();
  for (const root of roots) {
    const abs = path.resolve(config.cwd, root);
    const info = await rootInfo(abs, root);
    if (info.isSymbolicLink()) {
      skipped.push({ file: abs, reason: "Symbolic link" });
      continue;
    }
    if (info.isFile()) {
      if (roots.length > 1 && (await explicitFileIgnored(abs, config, base))) continue;
      files.push(abs);
      continue;
    }
    if (!info.isDirectory()) continue;
    if (!(await markSeen(abs, seen))) continue;
    const layers = config.useGitignore ? await loadParentGitignores(abs) : [];
    await walk(abs, abs, config, base, layers, files, skipped, seen);
  }
  return { files: unique(files), skipped };
}

async function rootInfo(abs, root) {
  try {
    return await lstat(abs);
  } catch {
    throw new Error(`Path not found: ${root}`);
  }
}

async function walk(dir, root, config, base, layers, files, skipped, seen) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (error) {
    skipped.push({ file: dir, reason: error.message });
    return;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      if (shouldSkipDir(entry.name, config)) continue;
      if (pathIgnored(full, root, true, base, layers)) continue;
      if (!(await markSeen(full, seen))) continue;
      const nextLayers = layers.slice();
      await addGitignore(full, nextLayers);
      await walk(full, root, config, base, nextLayers, files, skipped, seen);
      continue;
    }
    if (!entry.isFile()) continue;
    considerFile(full, root, config, base, layers, files);
  }
}

function considerFile(full, root, config, base, layers, files) {
  if (!hasExtension(path.basename(full), config.extensions)) return;
  if (pathIgnored(full, root, false, base, layers)) return;
  files.push(full);
}

function shouldSkipDir(name, config) {
  if (HARD_SKIP.has(name)) return true;
  return config.skipDirs.includes(name);
}

function pathIgnored(abs, root, isDir, base, layers) {
  const rel = toPosix(path.relative(root, abs));
  if (rel && base.ignores(isDir ? `${rel}/` : rel)) return true;
  return ignoredByLayers(abs, isDir, layers);
}

async function explicitFileIgnored(abs, config, base) {
  const layers = config.useGitignore ? await loadParentGitignores(path.dirname(abs)) : [];
  const name = path.basename(abs);
  if (!hasExtension(name, config.extensions) && !config.extensions.some((ext) => name.toLowerCase().endsWith(ext.toLowerCase()))) {
    return false;
  }
  return pathIgnored(abs, path.dirname(abs), false, base, layers);
}

async function loadParentGitignores(startDir) {
  const layers = [];
  const dirs = [];
  let dir = startDir;
  for (let i = 0; i < 16; i++) {
    dirs.push(dir);
    if (existsSync(path.join(dir, ".git"))) break;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  dirs.reverse();
  for (const item of dirs) await addGitignore(item, layers);
  return layers;
}

async function addGitignore(dir, layers) {
  if (layers.some((layer) => layer.dir === dir)) return;
  try {
    const file = path.join(dir, ".gitignore");
    if (!(await lstat(file)).isFile()) return;
    const text = await readFile(file, "utf8");
    layers.push({ dir, matcher: ignore({ ignorecase: false }).add(text) });
  } catch {
    // no gitignore here
  }
}

function ignoredByLayers(abs, isDir, layers) {
  let matched = null;
  for (const layer of layers) {
    const rel = toPosix(path.relative(layer.dir, abs));
    if (!rel || rel.startsWith("..")) continue;
    const result = layer.matcher.test(isDir ? `${rel}/` : rel);
    if (result.ignored || result.unignored) matched = result;
  }
  return Boolean(matched?.ignored);
}

function hasExtension(name, extensions) {
  const lower = name.toLowerCase();
  if (lower.endsWith(".d.ts") && !extensions.some((ext) => ext.toLowerCase() === ".d.ts")) return false;
  return extensions.some((ext) => lower.endsWith(ext.toLowerCase()));
}

function toPosix(value) {
  return value.split(path.sep).join("/");
}

function unique(items) {
  return [...new Set(items)];
}

export function normalizePaths(paths) {
  if (paths == null) return ["."];
  return Array.isArray(paths) ? paths : [paths];
}

async function markSeen(target, seen) {
  let real = target;
  try {
    real = await realpath(target);
  } catch {
    real = target;
  }
  if (seen.has(real)) return false;
  seen.add(real);
  return true;
}
