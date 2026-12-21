# react-complexity

Analyze a React file or rank files, top-level components and functions by complexity. The report shows which parts of your code contribute most to the score.

## Quick start

With Node.js 20 or newer, run these commands from this repository. Replace the example path with a file in your React project.

```sh
npm ci
npm start -- path/to/project/src/App.tsx
```

A single-file report breaks down the score and highlights relevant lines of code. For example, it can flag deeply nested JSX or an effect without a dependency array.

## Scan a project

```sh
# Show the 10 highest-scoring files
npm start -- path/to/project/src --top 10

# Rank individual components and explain their scores
npm start -- path/to/project/src --by component --explain

# Rank the top 10 functions in this repository, including non-React files
npm start -- . --all-files --by function --top 10

# Export a JSON report
node bin/react-complexity.js path/to/project/src --format json > report.json
```

`--by function` ranks declarations, expressions, arrows, methods and nested callbacks. It includes all functions in matching React files by default. Use `--all-files` for plain JS/TS projects. A parent includes its nested functions; each nested function also gets its own score starting at zero nesting. Scores overlap, so don't sum them. Files without functions have no rows.

Results show `file:line:name`. Nested names include their parent, and repeated names get `#2`, `#3`, etc. Baselines use names rather than line numbers, so reordering anonymous callbacks can change which ones are compared. Use `--sort cognitive` for control-flow complexity or `--explain` for score details. The JavaScript API exports `analyzeFunctions(code, filename, options)`.

To explore results in the terminal, run:

```sh
npm start -- path/to/project/src --interactive
```

Enter a result number to inspect it, `o 2` to open the second finding in your editor, `b` to go back, or `q` to quit.

## Understand the score

The score combines control flow, JSX nesting, hooks, effects, code size, and extra components in the same file. Each metric adds points when it exceeds its configured baseline. Its weight determines how many points it adds. The first component in a file is free.

Use `--sort density` to compare files by points per 100 source lines. Findings suggest code to review and don't add extra points.

To customize weights, baselines, and finding thresholds, generate `react-complexity.config.json`:

```sh
npm start -- --init
```

## Track changes

Save a baseline before refactoring, then compare scores using the same paths and settings:

```sh
npm start -- path/to/project/src --save-baseline baseline.json
npm start -- path/to/project/src --compare-baseline baseline.json
```

By default, the comparison exits with code `1` if any score increases. New entries start at zero. Add `--baseline-tolerance 2` to allow an increase of up to two points per entry.

Run `npm start -- --help` for all options.
