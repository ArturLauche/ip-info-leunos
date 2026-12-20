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
import { buildHelpText, formatJsonResult, formatResult, plain } from "./output.ts";
import { classifyError, EXIT_OK, UsageError } from "./errors.ts";

const CLI_VERSION = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "package.json"), "utf8"),
).version as string;

export async function run(argv: string[]): Promise<number> {
  const color = Boolean(
    process.stdout.isTTY && process.stdout.hasColors() && !process.env.NO_COLOR && process.env.TERM !== "dumb",
  );
  let help = "pnpm cli --help";
  try {
    const args = parseArgs(argv);

    if (args.globals.version) {
      process.stdout.write(`${CLI_VERSION}\n`);
      return EXIT_OK;
    }

    const command = args.command ? findCommand(args.command) : undefined;
    if (args.command && !command) throw new UsageError(`Unknown command: "${args.command}".`);
    if (args.globals.help) {
      process.stdout.write(buildHelpText(CLI_VERSION, command, color) + "\n");
      return EXIT_OK;
    }
    if (!command) {
      process.stderr.write(buildHelpText(CLI_VERSION) + "\n");
      return 2;
    }

    help = `pnpm cli ${command.name} --help`;
    const request = command.buildRequest(args);
    const result = await executeRequest(
      args.globals.baseUrl,
      request,
      args.globals.timeoutMs,
    );

    const output = args.globals.json
      ? formatJsonResult(result.data)
      : formatResult(result.data, command.name, args.positionals[0], color, process.stdout.columns || 80);
    process.stdout.write(output + "\n");
    return EXIT_OK;
  } catch (error) {
    const { message, exitCode } = classifyError(error);
    const hint = error instanceof UsageError ? `\n  Try ${help}` : "";
    process.stderr.write(`  ${plain(message)}${hint}\n`);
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
