/**
 * Output formatting for the CLI.
 *
 * Default output is human-readable: a short headline plus pretty-printed
 * JSON for complex payloads. With --json, only the raw payload is written
 * to stdout as machine-readable JSON with no decorations.
 */

/** Serializes a payload as pretty-printed JSON. */
export function toJson(data: unknown): string {
  return JSON.stringify(data, null, 2);
}

/**
 * Formats a successful result for terminal display.
 *
 * Primitive payloads print on one line; objects and arrays print as
 * pretty-printed JSON. The goal is readable output without a formatting
 * framework.
 */
export function formatResult(data: unknown): string {
  if (data === null || data === undefined) {
    return "(no data)";
  }
  if (typeof data === "string") {
    return data;
  }
  if (typeof data === "number" || typeof data === "boolean") {
    return String(data);
  }
  return toJson(data);
}

/**
 * Formats a successful result for --json mode: always valid JSON on stdout.
 */
export function formatJsonResult(data: unknown): string {
  return toJson(data);
}

/** Builds the help text for the CLI. */
export function buildHelpText(version: string): string {
  return `ip-info-leunos CLI ${version}

Usage: pnpm cli <command> [target] [options]

Commands:
  ip <ip-or-domain>                              Look up public IP metadata
  dns <domain-or-ip>                             Resolve DNS records
  whois <domain-or-ip>                           Query WHOIS/RDAP data
  asn <asn>                                      Look up an ASN profile (e.g. AS8881)
  cdn <url-or-domain>                            Detect CDN providers
  ping <host> --port <port> [--mode tcp|udp|eb]  Check port reachability
  reputation <ip>                                Check IP reputation

Global options:
  --base-url <url>       Server URL (default: http://localhost:3000)
  --json                 Machine-readable JSON output on stdout
  --timeout <ms>         Request deadline in milliseconds (default: 30000)
  --help                 Show this help text
  --version              Show the CLI version

Ping options:
  --port <port>          Target port (1-65535, required)
  --mode <mode>          tcp (default), udp, or eb (HTTP endpoint check)
  --probe-timeout <ms>   Server-side probe timeout, 500-10000 ms (default: 3000)

Examples:
  pnpm cli ip 8.8.8.8
  pnpm cli dns example.com
  pnpm cli asn AS8881
  pnpm cli ping example.com --port 443
  pnpm cli dns example.com --base-url https://your-deployment.example --json

Exit codes:
  0  Success
  1  Network, HTTP, timeout, or API failure
  2  Command usage error

The selected server enforces public target restrictions and rate limits.
Provider API keys remain server-side and are never needed by the CLI.`;
}
