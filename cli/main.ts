/**
 * Thin entry point for the ip-info-leunos CLI.
 *
 * Runs on Node 24 built-in type stripping: `node cli/main.ts`.
 * All logic lives in the sibling modules; this file only wires them
 * together and maps the outcome to a process exit code.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { parseArgs } from "./args.ts";
import { findCommand } from "./commands.ts";
import { executeRequest } from "./http.ts";
import { buildHelpText, formatJsonResult, formatResult } from "./output.ts";
import { classifyError, EXIT_OK, UsageError } from "./errors.ts";

const CLI_VERSION = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "package.json"), "utf8"),
).version as string;

export async function run(argv: string[]): Promise<number> {
  try {
    const args = parseArgs(argv);

    if (args.globals.version) {
      process.stdout.write(`${CLI_VERSION}\n`);
      return EXIT_OK;
    }

    if (args.globals.help || args.command === null) {
      if (args.command === null && !args.globals.help) {
        process.stderr.write(buildHelpText(CLI_VERSION) + "\n");
        return 2;
      }
      process.stdout.write(buildHelpText(CLI_VERSION) + "\n");
      return EXIT_OK;
    }

    const command = findCommand(args.command);
    if (!command) {
      throw new UsageError(
        `Unknown command: "${args.command}". Run with --help to list commands.`,
      );
    }

    const request = command.buildRequest(args);
    const result = await executeRequest(
      args.globals.baseUrl,
      request,
      args.globals.timeoutMs,
    );

    const output = args.globals.json
      ? formatJsonResult(result.data)
      : formatResult(result.data);
    process.stdout.write(output + "\n");
    return EXIT_OK;
  } catch (error) {
    const { message, exitCode } = classifyError(error);
    process.stderr.write(message + "\n");
    return exitCode;
  }
}

// Entry point: only run when executed directly, not when imported by tests.
const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  run(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
