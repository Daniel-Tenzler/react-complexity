import path from "node:path";

export function relativePath(file, cwd) {
  return (path.relative(cwd, path.resolve(cwd, file)) || ".").split(path.sep).join("/");
}

export function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
  }
  return value;
}

export function entryKey(entry) {
  return JSON.stringify([entry.file, entry.kind, entry.name]);
}
