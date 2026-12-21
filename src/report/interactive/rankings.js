import { rankResults } from "../../scan/index.js";
import { normalizeSort } from "../../model/index.js";
import { formatExplanation, formatPrecise, relativeName } from "../format/index.js";
import { DETAIL_HELP } from "./detail.js";

const PAGE_SIZE = 10;
const HELP = "Enter a result number to inspect · n/p next/previous page · /text filter (/ clears) · s metric sort · q quit";

export function showList(session) {
  const { config, report, output, filter, sort } = session;
  const query = filter.toLowerCase();
  const matches = report.results.filter(item => relativeName(item, config).toLowerCase().includes(query));
  const entries = rankResults(matches, { ...config, sort, top: 0 }).shown;
  session.entries = entries;
  const pages = Math.max(1, Math.ceil(entries.length / PAGE_SIZE));
  const page = Math.min(session.page, pages - 1);
  session.page = page;
  output.write(`\nReact complexity explorer · ${entries.length} entries · sort ${sort}${filter ? ` · filter "${filter}"` : ""}\n`);
  output.write(`Page ${page + 1}/${pages}\n`);
  for (let i = page * PAGE_SIZE; i < Math.min(entries.length, (page + 1) * PAGE_SIZE); i++) {
    const item = entries[i];
    output.write(`  ${String(i + 1).padStart(3)}  score ${formatPrecise(item.score).padStart(7)}  ${relativeName(item, config)}  (${item.findings?.length || 0} findings)\n`);
  }
  if (!entries.length) output.write("No matching entries. Use / to clear the filter, or q to quit.\n");
  output.write(`${HELP}\n`);
}

function selectEntry(session, number) {
  const selected = session.entries[number - 1];
  if (!selected) return session.errors.write("Choose a valid result number.\n");
  session.selected = selected;
  const explanation = formatExplanation(selected, { ...session.config, numberFindings: true });
  session.output.write(`\n${explanation}\n${DETAIL_HELP}\n`);
}

export function handleList(session, command) {
  if (/^\d+$/.test(command)) return selectEntry(session, Number(command));
  if (command.startsWith("/")) {
    session.filter = command.slice(1).trim();
    session.page = 0;
  } else if (command.startsWith("s ")) {
    try {
      session.sort = normalizeSort(command.slice(2).trim());
      session.page = 0;
    } catch (error) {
      return session.errors.write(`${error.message}\n`);
    }
  } else if (command === "n" || command === "p") {
    session.page = Math.max(0, session.page + (command === "n" ? 1 : -1));
  } else return session.output.write(`${HELP}\n`);
  showList(session);
}
