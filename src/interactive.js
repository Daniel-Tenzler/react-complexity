import { createInterface } from "node:readline";
import { showList, handleList } from "./interactive/rankings.js";
import { handleDetail } from "./interactive/detail.js";

function createPrompt(session) {
  const rl = createInterface({ input: session.input, output: session.output, terminal: true });
  session.rl = rl;
  rl.on("SIGINT", () => rl.close());
  const lines = rl[Symbol.asyncIterator]();
  return async text => {
    rl.setPrompt(text);
    rl.prompt();
    const next = await lines.next();
    return next.done ? null : next.value;
  };
}

export async function exploreReport(report, config, io = {}) {
  const session = {
    report, config, io,
    input: io.stdin || process.stdin,
    output: io.stdout || process.stdout,
    errors: io.stderr || process.stderr,
    sort: config.sort,
    filter: "",
    page: 0,
    selected: null,
  };
  const prompt = io.prompt || createPrompt(session);
  try {
    showList(session);
    while (true) {
      const command = (await prompt(session.selected ? "detail> " : "explore> "))?.trim();
      if (command == null || command === "q" || command === "quit") break;
      if (!session.selected) handleList(session, command);
      else if (command === "b" || command === "back") {
        session.selected = null;
        showList(session);
      } else await handleDetail(session, command);
    }
  } finally {
    session.rl?.close();
  }
}
