/**
 * Command-line argument parsing for the thin API client.
 *
 * Produces a structured parse result or throws UsageError (exit code 2).
 * Global options may appear before or after the command name.
 */

import { UsageError } from "./errors.ts";

export const DEFAULT_BASE_URL = "http://localhost:3000";
export const DEFAULT_TIMEOUT_MS = 30_000;

export interface GlobalOptions {
  baseUrl: string;
  json: boolean;
  timeoutMs: number;
  help: boolean;
  version: boolean;
}

export interface ParsedArgs {
  globals: GlobalOptions;
  command: string | null;
  positionals: string[];
  flags: Map<string, string>;
}

const KNOWN_GLOBAL_FLAGS: ReadonlySet<string> = new Set([
  "--base-url",
  "--json",
  "--timeout",
  "--help",
  "--version",
]);

/** Flags that consume the next argv entry as their value. */
const VALUE_FLAGS: ReadonlySet<string> = new Set(["--base-url", "--timeout"]);

/**
 * Validates a base URL: must be HTTP or HTTPS with no embedded credentials.
 * Returns the normalized origin string (no trailing slash).
 */
export function validateBaseUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UsageError(`Invalid --base-url: "${raw}" is not a valid URL.`);
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new UsageError(
      `Invalid --base-url: only http:// and https:// URLs are supported, got "${url.protocol}//".`,
    );
  }

  if (url.username || url.password) {
    throw new UsageError("Invalid --base-url: credentials in URLs are not allowed.");
  }

  return url.origin;
}

function parseTimeout(raw: string): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 300_000) {
    throw new UsageError(
      `Invalid --timeout: "${raw}" is not an integer between 1 and 300000 milliseconds.`,
    );
  }
  return value;
}

export function parseArgs(argv: string[]): ParsedArgs {
  const globals: GlobalOptions = {
    baseUrl: DEFAULT_BASE_URL,
    json: false,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    help: false,
    version: false,
  };

  const positionals: string[] = [];
  const flags = new Map<string, string>();
  let command: string | null = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === "--") {
      // Everything after -- is positional.
      for (i += 1; i < argv.length; i += 1) positionals.push(argv[i]);
      break;
    }

    if (arg.startsWith("--")) {
      const eqIndex = arg.indexOf("=");
      const flagName = eqIndex === -1 ? arg : arg.slice(0, eqIndex);
      const inlineValue = eqIndex === -1 ? null : arg.slice(eqIndex + 1);

      if (KNOWN_GLOBAL_FLAGS.has(flagName)) {
        switch (flagName) {
          case "--base-url": {
            const raw = inlineValue ?? argv[++i];
            if (raw === undefined) {
              throw new UsageError("--base-url requires a value.");
            }
            globals.baseUrl = validateBaseUrl(raw);
            break;
          }
          case "--timeout": {
            const raw = inlineValue ?? argv[++i];
            if (raw === undefined) {
              throw new UsageError("--timeout requires a value.");
            }
            globals.timeoutMs = parseTimeout(raw);
            break;
          }
          case "--json":
            globals.json = true;
            break;
          case "--help":
            globals.help = true;
            break;
          case "--version":
            globals.version = true;
            break;
        }
        continue;
      }

      // Command-specific flag: stored for the command to interpret.
      if (VALUE_FLAGS.has(flagName)) {
        // Already handled above; unreachable but keeps the type narrow.
        continue;
      }

      if (inlineValue !== null) {
        flags.set(flagName, inlineValue);
      } else if (i + 1 < argv.length && !argv[i + 1].startsWith("--")) {
        flags.set(flagName, argv[++i]);
      } else {
        flags.set(flagName, "");
      }
      continue;
    }

    if (arg.startsWith("-") && arg.length > 1) {
      throw new UsageError(`Unknown option: ${arg}`);
    }

    if (command === null) {
      command = arg;
    } else {
      positionals.push(arg);
    }
  }

  // Re-validate base URL if it was set via the default path.
  globals.baseUrl = validateBaseUrl(globals.baseUrl);

  return { globals, command, positionals, flags };
}

/** Reads a command flag value, throwing UsageError when missing. */
export function requireFlag(flags: Map<string, string>, name: string): string {
  const value = flags.get(name);
  if (value === undefined || value === "") {
    throw new UsageError(`Missing required option ${name}.`);
  }
  return value;
}

/** Reads an optional command flag value. */
export function optionalFlag(flags: Map<string, string>, name: string): string | undefined {
  const value = flags.get(name);
  return value === "" ? undefined : value;
}
