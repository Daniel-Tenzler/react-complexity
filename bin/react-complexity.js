#!/usr/bin/env node
import { main } from "../src/cli/index.js";

main().then((code) => {
  process.exitCode = code || 0;
});
