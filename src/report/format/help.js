import { METRIC_KEYS, METRICS } from "../../model/index.js";

export function helpText() {
  const metricLines = METRIC_KEYS.map((key) => {
    const meta = METRICS[key];
    return `  ${key.padEnd(22)} weight ${String(meta.weight).padStart(4)}   base ${String(meta.baseline).padStart(2)}   ${meta.description}`;
  });
  return `react-complexity — rank JSX/React files by complexity

Usage:
  node bin/react-complexity.js [paths...]
  npm start -- [paths...]
  react-complexity [paths...] [options]

Score:
  Parses each file with Babel and scores an AST, not a text heuristic.
  score   = Σ max(0, metric - baseline) × weight
  density = score / sloc × 100

  cognitive is Sonar-style: control-flow breaks add 1, plus the nesting
  level. else / else-if add 1 with no nesting bonus. Nested functions increase
  nesting. A run of the same && or || operator adds 1, not 1 per operator.
  Nullish coalescing adds cyclomatic decisions but no cognitive points.
  effects are an extra penalty on top of hooks.
  importHops counts ../ in relative import paths. Package imports and ./
  add nothing; each parent directory adds 1.
  The first top-level component in a file is free. Each further one is charged,
  because several components in one file are harder to understand than the same
  components in separate files.

  Explanations include source-linked findings and contextual suggestions.
  Findings are review signals, not confirmed defects or performance problems.
  maxProps counts explicit destructuring only; opaque props shapes are unknown.

  A single file prints a breakdown. A directory prints a ranked table.
  Pass a path to scan a repo other than the current directory.

Examples:
  react-complexity
  react-complexity src --top 10
  react-complexity src --interactive --by component
  react-complexity src --all-files --by function --sort cognitive
  react-complexity src --sort density
  react-complexity src/App.tsx
  react-complexity src --weight jsxDepth=4 --weight sloc=0
  react-complexity src --replace-weights --weight cognitive=1
  react-complexity src --format json > report.json
  react-complexity --init
  react-complexity src --max-score 80 --quiet
  react-complexity src --save-baseline complexity-baseline.json
  react-complexity src --compare-baseline complexity-baseline.json
  react-complexity src --compare-baseline complexity-baseline.json --baseline-tolerance 2

Options:
  -c, --config <file>       JSON config file (.json)
  -t, --top <n>             Rows to show (default 25, 0 = all)
  -s, --sort <metric>       score, density, file, or any metric
  -r, --reverse             Low to high
  -f, --format <fmt>        table, json, csv, md, list
  -e, --explain             Breakdown for each shown row
  -i, --interactive         Browse rankings and findings in a terminal
      --editor <command>   Editor command (default VISUAL, EDITOR, then code)
      --ext <list>          Extensions, comma-separated (default jsx,tsx,js,ts)
      --ignore <pattern>    Extra gitignore-style pattern (repeatable)
      --include-tests       Include test and spec files
      --include-stories     Include story files
      --all-files           Include files with no JSX, hooks, or React import
      --no-gitignore        Do not read .gitignore
      --weight <k=v>        Override a weight (repeatable or comma-separated)
      --baseline <k=v>      Override a baseline
      --replace-weights     Start weights at 0, then apply --weight
      --columns <list>      Table columns
      --by <file|component|function>
                            Rank files, top-level components, or functions (including nested functions)
      --min-score <n>       Hide rows below this score
      --max-score <n>       Exit 1 if any file's score is higher
      --fail-on <k=v>       Exit 1 if a metric exceeds a value
      --save-baseline <file> Save all entries to a versioned JSON baseline
      --compare-baseline <file> Report changes; exit 1 for score regressions
      --baseline-tolerance <n> Allowed increase per entry (default 0)
      --force              Allow replacing an existing baseline/config file
      --init [file]         Write a JSON config (default react-complexity.config.json)
      --show-config         Print the resolved config and exit
      --strict              Exit 1 on parse errors
      --compact             Minified JSON
      --no-color            Disable color
  -q, --quiet               Hide the summary footer
  -v, --verbose             Show zero-weight metrics in breakdowns
  -h, --help                Show this help

Metrics:
${metricLines.join("\n")}

Config:
  Searches the scan target, then the current directory, for
  react-complexity.config.json, .react-complexity.json,
  or package.json "reactComplexity".
  Partial weights merge into the defaults. --replace-weights disables that.
  node_modules and .git are never descended into.
`;
}
