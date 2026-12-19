const ALIASES = {
  c: "config",
  t: "top",
  s: "sort",
  f: "format",
  e: "explain",
  r: "reverse",
  q: "quiet",
  v: "verbose",
  h: "help",
  i: "interactive",
};

const multi = new Set(["ignore", "weight", "baseline", "failOn", "ext", "columns"]);
const numbers = new Set(["top", "minScore", "maxScore", "baselineTolerance"]);
const flags = new Set([
  "help", "version", "explain", "reverse", "quiet", "verbose", "init", "force", "showConfig",
  "includeTests", "includeStories", "allFiles", "noGitignore", "replaceWeights", "compact",
  "strict", "noColor", "color", "interactive",
]);
const known = new Set([
  ...flags, ...multi, ...numbers, "config", "sort", "format", "by", "saveBaseline", "compareBaseline", "editor",
]);

export function parseArgv(argv) {
  const parsed = {
    positionals: [],
    ignore: [],
    weight: [],
    baseline: [],
    failOn: [],
    ext: [],
    columns: [],
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--") {
      parsed.positionals.push(...argv.slice(i + 1));
      break;
    }
    if (!arg.startsWith("-") || arg === "-") {
      parsed.positionals.push(arg);
      continue;
    }
    const { name, rawName, inline } = parseOption(arg);
    if (flags.has(name)) {
      setFlag(parsed, name, inline);
    } else {
      setValue(parsed, name, rawName, inline ?? argv[++i]);
    }
  }
  return parsed;
}

function parseOption(arg) {
  const body = arg.replace(/^--?/, "");
  const eq = body.indexOf("=");
  const rawName = eq === -1 ? body : body.slice(0, eq);
  const inline = eq === -1 ? undefined : body.slice(eq + 1);
  const name = ALIASES[rawName] || kebab(rawName);
  if (!known.has(name)) throw new Error(`Unknown option --${rawName}. Run --help for options.`);
  return { name, rawName, inline };
}

function setFlag(parsed, name, inline) {
  if (name === "init" && inline !== undefined) {
    parsed.init = true;
    parsed.initPath = inline;
  } else parsed[name] = inline !== "false" && inline !== "0";
}

function setValue(parsed, name, rawName, value) {
  if (value === undefined || value.startsWith("-")) throw new Error(`Option --${rawName} needs a value`);
  if (numbers.has(name)) {
    const number = Number(value);
    if (!Number.isFinite(number)) throw new Error(`Option --${rawName} must be a number`);
    parsed[name] = number;
  } else if (multi.has(name)) parsed[name].push(value);
  else parsed[name] = value;
}

function kebab(value) {
  return value.replace(/-([a-z])/g, (_, char) => char.toUpperCase());
}
