/**
 * Command definitions: translate terminal commands into HTTP requests
 * against the existing API routes. No parallel endpoints are invented;
 * every path, method, and parameter mirrors the route handlers under
 * app/api. Local validation provides fast feedback for obvious syntax
 * errors only. The server remains authoritative for all security and
 * input validation.
 */

import { normalizeAsnInput, AsnValidationError } from "../lib/asn-id.ts";
import { UsageError } from "./errors.ts";
import { optionalFlag, requireFlag, type ParsedArgs } from "./args.ts";

export interface HttpRequest {
  method: "GET" | "POST";
  /** Path beginning with /api, including any path parameters. */
  path: string;
  /** Query parameters, encoded with URLSearchParams. */
  query?: URLSearchParams;
  /** JSON-serializable body for POST requests. */
  body?: unknown;
}

export interface CommandSpec {
  readonly name: string;
  readonly summary: string;
  readonly usage: string;
  buildRequest: (args: ParsedArgs) => HttpRequest;
}

function requireTarget(args: ParsedArgs): string {
  const target = args.positionals[0];
  if (!target || !target.trim()) {
    throw new UsageError(`The "${args.command}" command requires a target argument.`);
  }
  return target.trim();
}

function assertNoExtraPositionals(args: ParsedArgs, allowed: number): void {
  if (args.positionals.length > allowed) {
    throw new UsageError(
      `Unexpected argument: "${args.positionals[allowed]}". Usage: ${args.command} ${COMMAND_USAGE[args.command ?? ""] ?? ""}`,
    );
  }
}

const COMMAND_USAGE: Record<string, string> = {
  ip: "<ip-or-domain>",
  dns: "<domain-or-ip>",
  whois: "<domain-or-ip>",
  asn: "<asn>",
  cdn: "<url-or-domain>",
  ping: "<host> --port <port> [--mode tcp|udp|eb]",
  reputation: "<ip>",
};

const PING_MODES: ReadonlySet<string> = new Set(["tcp", "udp", "eb"]);

function buildPingRequest(args: ParsedArgs): HttpRequest {
  const target = requireTarget(args);
  assertNoExtraPositionals(args, 1);

  const portRaw = requireFlag(args.flags, "--port");
  const port = Number(portRaw);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new UsageError(`Invalid --port: "${portRaw}" is not an integer between 1 and 65535.`);
  }

  const mode = optionalFlag(args.flags, "--mode") ?? "tcp";
  if (!PING_MODES.has(mode)) {
    throw new UsageError(
      `Invalid --mode: "${mode}". Supported modes: ${[...PING_MODES].join(", ")}.`,
    );
  }

  const body: Record<string, unknown> = { mode, target, port };

  const probeTimeout = optionalFlag(args.flags, "--probe-timeout");
  if (probeTimeout !== undefined) {
    const timeoutMs = Number(probeTimeout);
    if (!Number.isInteger(timeoutMs) || timeoutMs < 500 || timeoutMs > 10_000) {
      throw new UsageError(
        `Invalid --probe-timeout: "${probeTimeout}" is not an integer between 500 and 10000 milliseconds.`,
      );
    }
    body.timeoutMs = timeoutMs;
  }

  return { method: "POST", path: "/api/ping", body };
}

export const COMMANDS: readonly CommandSpec[] = [
  {
    name: "ip",
    summary: "Look up public IP metadata (geo, ISP, proxy and connection hints).",
    usage: "ip <ip-or-domain>",
    buildRequest: (args) => {
      const target = requireTarget(args);
      assertNoExtraPositionals(args, 1);
      return {
        method: "GET",
        path: "/api/ip",
        query: new URLSearchParams({ ip: target }),
      };
    },
  },
  {
    name: "dns",
    summary: "Resolve DNS records (A, AAAA, CNAME, MX, NS, TXT, SOA, SRV, CAA, PTR).",
    usage: "dns <domain-or-ip>",
    buildRequest: (args) => {
      const target = requireTarget(args);
      assertNoExtraPositionals(args, 1);
      return {
        method: "GET",
        path: "/api/dns",
        query: new URLSearchParams({ target }),
      };
    },
  },
  {
    name: "whois",
    summary: "Query WHOIS/RDAP registration data for a domain or IP.",
    usage: "whois <domain-or-ip>",
    buildRequest: (args) => {
      const target = requireTarget(args);
      assertNoExtraPositionals(args, 1);
      return {
        method: "GET",
        path: "/api/whois",
        query: new URLSearchParams({ target }),
      };
    },
  },
  {
    name: "asn",
    summary: "Look up an ASN profile (holder, prefixes, peering, routing).",
    usage: "asn <asn>",
    buildRequest: (args) => {
      const raw = requireTarget(args);
      assertNoExtraPositionals(args, 1);
      let normalized: string;
      try {
        normalized = normalizeAsnInput(raw).asn;
      } catch (error) {
        if (error instanceof AsnValidationError) {
          throw new UsageError(error.message);
        }
        throw error;
      }
      return {
        method: "GET",
        path: `/api/asn/${encodeURIComponent(normalized)}`,
      };
    },
  },
  {
    name: "cdn",
    summary: "Detect CDN and edge-provider signals for a public URL or domain.",
    usage: "cdn <url-or-domain>",
    buildRequest: (args) => {
      const target = requireTarget(args);
      assertNoExtraPositionals(args, 1);
      return {
        method: "GET",
        path: "/api/cdn",
        query: new URLSearchParams({ target }),
      };
    },
  },
  {
    name: "ping",
    summary: "Run a bounded TCP, UDP, or HTTP endpoint reachability check.",
    usage: "ping <host> --port <port> [--mode tcp|udp|eb] [--probe-timeout <ms>]",
    buildRequest: buildPingRequest,
  },
  {
    name: "reputation",
    summary: "Check IP reputation across blocklists and threat feeds.",
    usage: "reputation <ip>",
    buildRequest: (args) => {
      const target = requireTarget(args);
      assertNoExtraPositionals(args, 1);
      return {
        method: "GET",
        path: "/api/reputation",
        query: new URLSearchParams({ ip: target }),
      };
    },
  },
];

export function findCommand(name: string): CommandSpec | undefined {
  return COMMANDS.find((command) => command.name === name);
}
