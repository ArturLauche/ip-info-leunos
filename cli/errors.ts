/**
 * CLI error types and exit-code mapping.
 *
 * Exit codes: 0 success, 2 command usage error, 1 network/HTTP/timeout/API
 * failure. Error identity comes from HTTP statuses and stable API error
 * codes, never from matching English message strings.
 */

export const EXIT_OK = 0;
export const EXIT_FAILURE = 1;
export const EXIT_USAGE = 2;

/** Command-line syntax error: missing argument, unknown flag, bad value. */
export class UsageError extends Error {
  readonly exitCode = EXIT_USAGE;

  constructor(message: string) {
    super(message);
    this.name = "UsageError";
  }
}

/** A failure classified by the CLI transport or the server API envelope. */
export class CliError extends Error {
  readonly exitCode = EXIT_FAILURE;
  readonly code: string;
  readonly details?: unknown;

  constructor(code: string, message: string, details?: unknown) {
    super(message);
    this.name = "CliError";
    this.code = code;
    this.details = details;
  }
}

/** Stable API error codes returned by the server envelope. */
const API_ERROR_CODES: ReadonlySet<string> = new Set([
  "bad_request",
  "invalid_target",
  "target_blocked",
  "rate_limited",
  "upstream_error",
  "timeout",
  "network_error",
]);

/** Human-readable label for a stable API error code. */
export function apiErrorCodeLabel(code: string): string {
  switch (code) {
    case "bad_request":
      return "bad request";
    case "invalid_target":
      return "invalid target";
    case "target_blocked":
      return "target blocked";
    case "rate_limited":
      return "rate limited";
    case "upstream_error":
      return "upstream error";
    case "timeout":
      return "timeout";
    case "network_error":
      return "network error";
    default:
      return code;
  }
}

export function isApiErrorCode(code: string): boolean {
  return API_ERROR_CODES.has(code);
}

/**
 * Maps any thrown value to a user-facing message and process exit code.
 * API errors are identified by their stable code; transport failures by
 * their Node error code or fetch failure mode. Node's fetch wraps system
 * errors (ECONNREFUSED, ENOTFOUND, …) in a TypeError cause chain.
 */
export function classifyError(error: unknown): { message: string; exitCode: number } {
  if (error instanceof UsageError) {
    return { message: error.message, exitCode: EXIT_USAGE };
  }

  if (error instanceof CliError) {
    return { message: formatCliError(error), exitCode: EXIT_FAILURE };
  }

  if (error instanceof Error) {
    if (error.name === "AbortError" || error.name === "TimeoutError") {
      return { message: "Request timed out.", exitCode: EXIT_FAILURE };
    }
    // Node fetch wraps the real system error in `cause`.
    const cause = (error as { cause?: unknown }).cause;
    if (cause instanceof Error) {
      const causeCode = (cause as NodeJS.ErrnoException).code;
      if (typeof causeCode === "string" && causeCode.length > 0) {
        return { message: `Network error: ${causeCode}`, exitCode: EXIT_FAILURE };
      }
    }
    const code = (error as NodeJS.ErrnoException).code;
    if (typeof code === "string" && code.length > 0) {
      return { message: `Network error: ${code}`, exitCode: EXIT_FAILURE };
    }
    return { message: error.message || "Request failed.", exitCode: EXIT_FAILURE };
  }

  return { message: "An unexpected error occurred.", exitCode: EXIT_FAILURE };
}

function formatCliError(error: CliError): string {
  const label = isApiErrorCode(error.code)
    ? apiErrorCodeLabel(error.code)
    : error.code;
  return `Error (${label}): ${error.message}`;
}
