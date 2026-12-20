/**
 * HTTP transport for the CLI: builds the request URL, executes fetch with
 * a deadline, and unwraps the server response envelope.
 *
 * Envelope processing reuses the client-safe helper from lib/api/client.ts
 * so the CLI and the web UI interpret API responses identically.
 */

import { unwrapApiResponse, ApiClientError } from "../lib/api/client.ts";
import { CliError, apiErrorCodeLabel, isApiErrorCode } from "./errors.ts";
import type { HttpRequest } from "./commands.ts";

export interface HttpResult {
  /** HTTP status code from the server. */
  status: number;
  /** Unwrapped data payload from a successful envelope. */
  data: unknown;
}

/** Builds the absolute request URL from the base URL and request spec. */
export function buildRequestUrl(baseUrl: string, request: HttpRequest): string {
  const url = new URL(request.path, baseUrl);
  if (request.query) {
    url.search = request.query.toString();
  }
  return url.toString();
}

/**
 * Maps a non-OK HTTP status without a parseable API envelope to a CliError.
 * Rate limiting (429) is called out explicitly; other statuses carry the
 * status code so the operator can diagnose proxy or server failures.
 */
export function httpStatusError(status: number): CliError {
  if (status === 429) {
    return new CliError("rate_limited", "Rate limit exceeded. Wait before retrying.");
  }
  if (status === 404) {
    return new CliError("not_found", "The server returned 404. Check the --base-url.");
  }
  if (status >= 500) {
    return new CliError(
      "upstream_error",
      `The server returned HTTP ${status}. The deployment may be misconfigured or overloaded.`,
    );
  }
  return new CliError("http_error", `The server returned HTTP ${status}.`);
}

/**
 * Executes one API request and returns the unwrapped data payload.
 *
 * Throws CliError for HTTP failures, invalid envelopes, and API error
 * responses; throws the fetch error itself for network/timeout failures so
 * classifyError can map Node error codes.
 */
export async function executeRequest(
  baseUrl: string,
  request: HttpRequest,
  timeoutMs: number,
  fetchFn: typeof fetch = fetch,
): Promise<HttpResult> {
  const url = buildRequestUrl(baseUrl, request);

  const init: RequestInit = {
    method: request.method,
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
  };

  if (request.body !== undefined) {
    init.headers = { ...init.headers, "content-type": "application/json" };
    init.body = JSON.stringify(request.body);
  }

  let response: Response;
  try {
    response = await fetchFn(url, init);
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new CliError("timeout", `Request to ${url} timed out after ${timeoutMs}ms.`);
    }
    if (error instanceof Error && error.name === "AbortError") {
      throw new CliError("timeout", `Request to ${url} was aborted.`);
    }
    throw error;
  }

  let payload: unknown;
  const text = await response.text();
  try {
    payload = JSON.parse(text);
  } catch {
    if (!response.ok) throw httpStatusError(response.status);
    throw new CliError(
      "upstream_error",
      "The server returned a non-JSON response. Check that --base-url points at an ip-info-leunos deployment.",
    );
  }

  if (!response.ok) {
    // A structured API error envelope carries the authoritative code.
    try {
      unwrapApiResponse(payload);
    } catch (error) {
      if (error instanceof ApiClientError) {
        throw new CliError(error.code, error.message, error.details);
      }
      throw error;
    }
    // Success envelope on an error status: treat as a transport-level failure.
    throw httpStatusError(response.status);
  }

  try {
    const data = unwrapApiResponse(payload);
    return { status: response.status, data };
  } catch (error) {
    if (error instanceof ApiClientError) {
      throw new CliError(error.code, error.message, error.details);
    }
    throw error;
  }
}

/** Formats an API error code and message for stderr display. */
export function formatApiError(code: string, message: string): string {
  const label = isApiErrorCode(code) ? apiErrorCodeLabel(code) : code;
  return `Error (${label}): ${message}`;
}
