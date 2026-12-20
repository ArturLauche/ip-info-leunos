import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_BASE_URL,
  DEFAULT_TIMEOUT_MS,
  parseArgs,
  validateBaseUrl,
} from "./args.ts";
import { COMMANDS, findCommand } from "./commands.ts";
import {
  buildRequestUrl,
  executeRequest,
  httpStatusError,
} from "./http.ts";
import {
  buildHelpText,
  formatJsonResult,
  formatResult,
  toJson,
} from "./output.ts";
import {
  apiErrorCodeLabel,
  classifyError,
  CliError,
  EXIT_FAILURE,
  EXIT_USAGE,
  UsageError,
} from "./errors.ts";

// ---------------------------------------------------------------------------
// Argument parsing
// ---------------------------------------------------------------------------

describe("parseArgs", () => {
  it("returns defaults for an empty argv", () => {
    const args = parseArgs([]);
    expect(args.globals.baseUrl).toBe(DEFAULT_BASE_URL);
    expect(args.globals.json).toBe(false);
    expect(args.globals.timeoutMs).toBe(DEFAULT_TIMEOUT_MS);
    expect(args.command).toBeNull();
    expect(args.positionals).toEqual([]);
  });

  it("parses a command with a positional target", () => {
    const args = parseArgs(["ip", "8.8.8.8"]);
    expect(args.command).toBe("ip");
    expect(args.positionals).toEqual(["8.8.8.8"]);
  });

  it("parses global flags before the command", () => {
    const args = parseArgs(["--json", "--base-url", "https://example.com", "dns", "example.com"]);
    expect(args.globals.json).toBe(true);
    expect(args.globals.baseUrl).toBe("https://example.com");
    expect(args.command).toBe("dns");
    expect(args.positionals).toEqual(["example.com"]);
  });

  it("parses global flags after the command", () => {
    const args = parseArgs(["dns", "example.com", "--json", "--timeout", "5000"]);
    expect(args.globals.json).toBe(true);
    expect(args.globals.timeoutMs).toBe(5000);
    expect(args.command).toBe("dns");
  });

  it("supports --flag=value syntax", () => {
    const args = parseArgs(["ip", "8.8.8.8", "--base-url=https://example.com", "--timeout=5000"]);
    expect(args.globals.baseUrl).toBe("https://example.com");
    expect(args.globals.timeoutMs).toBe(5000);
  });

  it("parses --help and --version", () => {
    expect(parseArgs(["--help"]).globals.help).toBe(true);
    expect(parseArgs(["--version"]).globals.version).toBe(true);
  });

  it("collects command-specific flags separately", () => {
    const args = parseArgs(["ping", "example.com", "--port", "443", "--mode", "udp"]);
    expect(args.command).toBe("ping");
    expect(args.positionals).toEqual(["example.com"]);
    expect(args.flags.get("--port")).toBe("443");
    expect(args.flags.get("--mode")).toBe("udp");
  });

  it("treats everything after -- as positional", () => {
    const args = parseArgs(["ip", "--", "--json"]);
    expect(args.command).toBe("ip");
    expect(args.positionals).toEqual(["--json"]);
    expect(args.globals.json).toBe(false);
  });

  it("throws UsageError for unknown short options", () => {
    expect(() => parseArgs(["-x"])).toThrow(UsageError);
  });

  it("throws UsageError for a missing --base-url value", () => {
    expect(() => parseArgs(["--base-url"])).toThrow(UsageError);
  });

  it("throws UsageError for a missing --timeout value", () => {
    expect(() => parseArgs(["--timeout"])).toThrow(UsageError);
  });

  it("throws UsageError for an invalid --timeout value", () => {
    expect(() => parseArgs(["--timeout", "abc"])).toThrow(UsageError);
    expect(() => parseArgs(["--timeout", "0"])).toThrow(UsageError);
    expect(() => parseArgs(["--timeout", "-5"])).toThrow(UsageError);
    expect(() => parseArgs(["--timeout", "999999"])).toThrow(UsageError);
  });
});

// ---------------------------------------------------------------------------
// Base URL validation
// ---------------------------------------------------------------------------

describe("validateBaseUrl", () => {
  it("accepts http and https URLs", () => {
    expect(validateBaseUrl("http://localhost:3000")).toBe("http://localhost:3000");
    expect(validateBaseUrl("https://example.com")).toBe("https://example.com");
    expect(validateBaseUrl("https://example.com:8443")).toBe("https://example.com:8443");
  });

  it("normalizes away paths and trailing slashes", () => {
    expect(validateBaseUrl("https://example.com/")).toBe("https://example.com");
    expect(validateBaseUrl("https://example.com/some/path")).toBe("https://example.com");
  });

  it("rejects non-HTTP protocols", () => {
    expect(() => validateBaseUrl("ftp://example.com")).toThrow(UsageError);
    expect(() => validateBaseUrl("ws://example.com")).toThrow(UsageError);
    expect(() => validateBaseUrl("file:///etc/passwd")).toThrow(UsageError);
  });

  it("rejects URLs with embedded credentials", () => {
    expect(() => validateBaseUrl("https://user@example.com")).toThrow(UsageError);
    expect(() => validateBaseUrl("https://user:pass@example.com")).toThrow(UsageError);
    expect(() => validateBaseUrl("http://:pass@example.com")).toThrow(UsageError);
  });

  it("rejects invalid URLs", () => {
    expect(() => validateBaseUrl("not-a-url")).toThrow(UsageError);
    expect(() => validateBaseUrl("")).toThrow(UsageError);
  });
});

// ---------------------------------------------------------------------------
// Command request construction
// ---------------------------------------------------------------------------

describe("command request construction", () => {
  function makeArgs(command: string, positionals: string[], flags: Record<string, string> = {}) {
    return {
      globals: {
        baseUrl: DEFAULT_BASE_URL,
        json: false,
        timeoutMs: DEFAULT_TIMEOUT_MS,
        help: false,
        version: false,
      },
      command,
      positionals,
      flags: new Map(Object.entries(flags)),
    };
  }

  it("builds a GET request for ip", () => {
    const cmd = findCommand("ip")!;
    const req = cmd.buildRequest(makeArgs("ip", ["8.8.8.8"]));
    expect(req.method).toBe("GET");
    expect(req.path).toBe("/api/ip");
    expect(req.query?.toString()).toBe("ip=8.8.8.8");
  });

  it("builds a GET request for dns", () => {
    const cmd = findCommand("dns")!;
    const req = cmd.buildRequest(makeArgs("dns", ["example.com"]));
    expect(req.method).toBe("GET");
    expect(req.path).toBe("/api/dns");
    expect(req.query?.toString()).toBe("target=example.com");
  });

  it("builds a GET request for whois", () => {
    const cmd = findCommand("whois")!;
    const req = cmd.buildRequest(makeArgs("whois", ["example.com"]));
    expect(req.method).toBe("GET");
    expect(req.path).toBe("/api/whois");
    expect(req.query?.toString()).toBe("target=example.com");
  });

  it("builds a GET request for cdn", () => {
    const cmd = findCommand("cdn")!;
    const req = cmd.buildRequest(makeArgs("cdn", ["example.com"]));
    expect(req.method).toBe("GET");
    expect(req.path).toBe("/api/cdn");
    expect(req.query?.toString()).toBe("target=example.com");
  });

  it("builds a GET request for reputation", () => {
    const cmd = findCommand("reputation")!;
    const req = cmd.buildRequest(makeArgs("reputation", ["8.8.8.8"]));
    expect(req.method).toBe("GET");
    expect(req.path).toBe("/api/reputation");
    expect(req.query?.toString()).toBe("ip=8.8.8.8");
  });

  it("normalizes ASN input in the path", () => {
    const cmd = findCommand("asn")!;
    expect(cmd.buildRequest(makeArgs("asn", ["AS8881"])).path).toBe("/api/asn/AS8881");
    expect(cmd.buildRequest(makeArgs("asn", ["8881"])).path).toBe("/api/asn/AS8881");
    expect(cmd.buildRequest(makeArgs("asn", ["as8881"])).path).toBe("/api/asn/AS8881");
  });

  it("rejects invalid ASN input with UsageError", () => {
    const cmd = findCommand("asn")!;
    expect(() => cmd.buildRequest(makeArgs("asn", ["not-an-asn"]))).toThrow(UsageError);
    expect(() => cmd.buildRequest(makeArgs("asn", ["AS99999999999"]))).toThrow(UsageError);
  });

  it("builds a POST request for ping with JSON body", () => {
    const cmd = findCommand("ping")!;
    const req = cmd.buildRequest(makeArgs("ping", ["example.com"], { "--port": "443" }));
    expect(req.method).toBe("POST");
    expect(req.path).toBe("/api/ping");
    expect(req.body).toEqual({ mode: "tcp", target: "example.com", port: 443 });
  });

  it("supports ping mode and probe-timeout flags", () => {
    const cmd = findCommand("ping")!;
    const req = cmd.buildRequest(
      makeArgs("ping", ["example.com"], { "--port": "53", "--mode": "udp", "--probe-timeout": "5000" }),
    );
    expect(req.body).toEqual({ mode: "udp", target: "example.com", port: 53, timeoutMs: 5000 });
  });

  it("rejects ping without --port", () => {
    const cmd = findCommand("ping")!;
    expect(() => cmd.buildRequest(makeArgs("ping", ["example.com"]))).toThrow(UsageError);
  });

  it("rejects ping with an invalid port", () => {
    const cmd = findCommand("ping")!;
    expect(() => cmd.buildRequest(makeArgs("ping", ["example.com"], { "--port": "0" }))).toThrow(UsageError);
    expect(() => cmd.buildRequest(makeArgs("ping", ["example.com"], { "--port": "65536" }))).toThrow(UsageError);
    expect(() => cmd.buildRequest(makeArgs("ping", ["example.com"], { "--port": "abc" }))).toThrow(UsageError);
  });

  it("rejects ping with an invalid mode", () => {
    const cmd = findCommand("ping")!;
    expect(() =>
      cmd.buildRequest(makeArgs("ping", ["example.com"], { "--port": "80", "--mode": "icmp" })),
    ).toThrow(UsageError);
  });

  it("rejects ping with an invalid probe-timeout", () => {
    const cmd = findCommand("ping")!;
    expect(() =>
      cmd.buildRequest(makeArgs("ping", ["example.com"], { "--port": "80", "--probe-timeout": "100" })),
    ).toThrow(UsageError);
    expect(() =>
      cmd.buildRequest(makeArgs("ping", ["example.com"], { "--port": "80", "--probe-timeout": "99999" })),
    ).toThrow(UsageError);
  });

  it("rejects a missing target for every command", () => {
    for (const cmd of COMMANDS) {
      expect(() => cmd.buildRequest(makeArgs(cmd.name, []))).toThrow(UsageError);
    }
  });

  it("rejects extra positional arguments", () => {
    const cmd = findCommand("ip")!;
    expect(() => cmd.buildRequest(makeArgs("ip", ["8.8.8.8", "extra"]))).toThrow(UsageError);
  });

  it("encodes special characters in query parameters", () => {
    const cmd = findCommand("dns")!;
    const req = cmd.buildRequest(makeArgs("dns", ["exاmple.com"]));
    expect(req.query?.toString()).toBe("target=ex%D8%A7mple.com");
  });

  it("findCommand returns undefined for unknown commands", () => {
    expect(findCommand("nonexistent")).toBeUndefined();
  });

  it("exposes all seven commands", () => {
    expect(COMMANDS.map((c) => c.name).sort()).toEqual([
      "asn",
      "cdn",
      "dns",
      "ip",
      "ping",
      "reputation",
      "whois",
    ]);
  });
});

// ---------------------------------------------------------------------------
// URL construction
// ---------------------------------------------------------------------------

describe("buildRequestUrl", () => {
  it("joins base URL and path", () => {
    const url = buildRequestUrl("http://localhost:3000", { method: "GET", path: "/api/ip" });
    expect(url).toBe("http://localhost:3000/api/ip");
  });

  it("appends query parameters", () => {
    const url = buildRequestUrl("http://localhost:3000", {
      method: "GET",
      path: "/api/dns",
      query: new URLSearchParams({ target: "example.com" }),
    });
    expect(url).toBe("http://localhost:3000/api/dns?target=example.com");
  });

  it("works with a deployed base URL", () => {
    const url = buildRequestUrl("https://ip-info.example.com", {
      method: "GET",
      path: "/api/asn/AS8881",
    });
    expect(url).toBe("https://ip-info.example.com/api/asn/AS8881");
  });
});

// ---------------------------------------------------------------------------
// Response unwrapping and HTTP handling
// ---------------------------------------------------------------------------

describe("executeRequest", () => {
  const baseUrl = "http://localhost:3000";

  function mockFetch(response: Response) {
    return vi.fn().mockResolvedValue(response) as unknown as typeof fetch;
  }

  it("unwraps a successful envelope", async () => {
    const fetchFn = mockFetch(
      Response.json({ ok: true, data: { ip: "8.8.8.8", country: "US" } }),
    );
    const result = await executeRequest(
      baseUrl,
      { method: "GET", path: "/api/ip", query: new URLSearchParams({ ip: "8.8.8.8" }) },
      5000,
      fetchFn,
    );
    expect(result.data).toEqual({ ip: "8.8.8.8", country: "US" });
    expect(result.status).toBe(200);
    expect(fetchFn).toHaveBeenCalledOnce();
    const [url, init] = (fetchFn as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe("http://localhost:3000/api/ip?ip=8.8.8.8");
    expect((init as RequestInit).method).toBe("GET");
  });

  it("sends a JSON body for POST requests", async () => {
    const fetchFn = mockFetch(Response.json({ ok: true, data: { ok: true } }));
    await executeRequest(
      baseUrl,
      { method: "POST", path: "/api/ping", body: { mode: "tcp", target: "example.com", port: 443 } },
      5000,
      fetchFn,
    );
    const [, init] = (fetchFn as ReturnType<typeof vi.fn>).mock.calls[0];
    expect((init as RequestInit).method).toBe("POST");
    expect((init as RequestInit).headers).toMatchObject({ "content-type": "application/json" });
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({
      mode: "tcp",
      target: "example.com",
      port: 443,
    });
  });

  it("throws CliError with the API code for error envelopes", async () => {
    const fetchFn = mockFetch(
      Response.json(
        { ok: false, error: { code: "rate_limited", message: "Slow down." } },
        { status: 429 },
      ),
    );
    await expect(
      executeRequest(baseUrl, { method: "GET", path: "/api/ip" }, 5000, fetchFn),
    ).rejects.toMatchObject({ code: "rate_limited", exitCode: EXIT_FAILURE });
  });

  it("throws CliError for invalid_target errors", async () => {
    const fetchFn = mockFetch(
      Response.json(
        { ok: false, error: { code: "invalid_target", message: "Please provide a valid public IP." } },
        { status: 400 },
      ),
    );
    await expect(
      executeRequest(baseUrl, { method: "GET", path: "/api/ip" }, 5000, fetchFn),
    ).rejects.toMatchObject({ code: "invalid_target" });
  });

  it("throws CliError for target_blocked errors", async () => {
    const fetchFn = mockFetch(
      Response.json(
        { ok: false, error: { code: "target_blocked", message: "Private ranges are not allowed." } },
        { status: 403 },
      ),
    );
    await expect(
      executeRequest(baseUrl, { method: "GET", path: "/api/ip" }, 5000, fetchFn),
    ).rejects.toMatchObject({ code: "target_blocked" });
  });

  it("maps a non-JSON error response to an HTTP status error", async () => {
    const fetchFn = mockFetch(new Response("<html>Bad Gateway</html>", { status: 502 }));
    await expect(
      executeRequest(baseUrl, { method: "GET", path: "/api/ip" }, 5000, fetchFn),
    ).rejects.toMatchObject({ code: "upstream_error" });
  });

  it("maps a non-JSON success response to an upstream error", async () => {
    const fetchFn = mockFetch(new Response("not json", { status: 200 }));
    await expect(
      executeRequest(baseUrl, { method: "GET", path: "/api/ip" }, 5000, fetchFn),
    ).rejects.toMatchObject({ code: "upstream_error" });
  });

  it("maps a 404 to a not_found error", async () => {
    const fetchFn = mockFetch(new Response("not found", { status: 404 }));
    await expect(
      executeRequest(baseUrl, { method: "GET", path: "/api/ip" }, 5000, fetchFn),
    ).rejects.toMatchObject({ code: "not_found" });
  });

  it("propagates network failures from fetch", async () => {
    const fetchFn = vi.fn().mockRejectedValue(new TypeError("fetch failed")) as unknown as typeof fetch;
    await expect(
      executeRequest(baseUrl, { method: "GET", path: "/api/ip" }, 5000, fetchFn),
    ).rejects.toThrow("fetch failed");
  });

  it("maps timeout aborts to a CliError with code timeout", async () => {
    const timeoutError = new Error("The operation timed out.");
    timeoutError.name = "TimeoutError";
    const fetchFn = vi.fn().mockRejectedValue(timeoutError) as unknown as typeof fetch;
    await expect(
      executeRequest(baseUrl, { method: "GET", path: "/api/ip" }, 5000, fetchFn),
    ).rejects.toMatchObject({ code: "timeout" });
  });

  it("passes the AbortSignal timeout to fetch", async () => {
    const fetchFn = mockFetch(Response.json({ ok: true, data: {} }));
    await executeRequest(baseUrl, { method: "GET", path: "/api/ip" }, 1234, fetchFn);
    const [, init] = (fetchFn as ReturnType<typeof vi.fn>).mock.calls[0];
    expect((init as RequestInit).signal).toBeInstanceOf(AbortSignal);
  });
});

describe("httpStatusError", () => {
  it("maps 429 to rate_limited", () => {
    expect(httpStatusError(429)).toMatchObject({ code: "rate_limited" });
  });

  it("maps 404 to not_found", () => {
    expect(httpStatusError(404)).toMatchObject({ code: "not_found" });
  });

  it("maps 5xx to upstream_error", () => {
    expect(httpStatusError(500)).toMatchObject({ code: "upstream_error" });
    expect(httpStatusError(503)).toMatchObject({ code: "upstream_error" });
  });

  it("maps other statuses to http_error", () => {
    expect(httpStatusError(400)).toMatchObject({ code: "http_error" });
    expect(httpStatusError(403)).toMatchObject({ code: "http_error" });
  });
});

// ---------------------------------------------------------------------------
// Output formatting
// ---------------------------------------------------------------------------

describe("output formatting", () => {
  it("formats objects as pretty-printed JSON", () => {
    const output = formatResult({ ip: "8.8.8.8", country: "US" });
    expect(output).toBe('{\n  "ip": "8.8.8.8",\n  "country": "US"\n}');
  });

  it("formats strings as-is", () => {
    expect(formatResult("hello")).toBe("hello");
  });

  it("formats numbers and booleans", () => {
    expect(formatResult(42)).toBe("42");
    expect(formatResult(true)).toBe("true");
  });

  it("formats null and undefined", () => {
    expect(formatResult(null)).toBe("(no data)");
    expect(formatResult(undefined)).toBe("(no data)");
  });

  it("formats arrays as pretty-printed JSON", () => {
    const output = formatResult([1, 2, 3]);
    expect(output).toBe("[\n  1,\n  2,\n  3\n]");
  });

  it("formatJsonResult always produces valid JSON", () => {
    expect(formatJsonResult({ a: 1 })).toBe('{\n  "a": 1\n}');
    expect(formatJsonResult("string")).toBe('"string"');
    expect(formatJsonResult(null)).toBe("null");
    expect(() => JSON.parse(formatJsonResult({ nested: { deep: [1, 2] } }))).not.toThrow();
  });

  it("toJson round-trips through JSON.parse", () => {
    const data = { ip: "8.8.8.8", flags: { mobile: false, proxy: true } };
    expect(JSON.parse(toJson(data))).toEqual(data);
  });

  it("buildHelpText includes all commands and exit codes", () => {
    const help = buildHelpText("1.2.3");
    expect(help).toContain("1.2.3");
    for (const cmd of COMMANDS) {
      expect(help).toContain(cmd.name);
    }
    expect(help).toContain("--base-url");
    expect(help).toContain("--json");
    expect(help).toContain("--timeout");
    expect(help).toContain("Exit codes");
  });
});

// ---------------------------------------------------------------------------
// Error mapping and exit codes
// ---------------------------------------------------------------------------

describe("classifyError", () => {
  it("maps UsageError to exit code 2", () => {
    const result = classifyError(new UsageError("Missing target."));
    expect(result.exitCode).toBe(EXIT_USAGE);
    expect(result.message).toBe("Missing target.");
  });

  it("maps CliError to exit code 1 with code label", () => {
    const result = classifyError(new CliError("rate_limited", "Slow down."));
    expect(result.exitCode).toBe(EXIT_FAILURE);
    expect(result.message).toContain("rate limited");
    expect(result.message).toContain("Slow down.");
  });

  it("maps CliError with unknown code to exit code 1", () => {
    const result = classifyError(new CliError("not_found", "Not found."));
    expect(result.exitCode).toBe(EXIT_FAILURE);
    expect(result.message).toContain("not_found");
  });

  it("maps TimeoutError to exit code 1", () => {
    const error = new Error("timed out");
    error.name = "TimeoutError";
    const result = classifyError(error);
    expect(result.exitCode).toBe(EXIT_FAILURE);
    expect(result.message).toContain("timed out");
  });

  it("maps AbortError to exit code 1", () => {
    const error = new Error("aborted");
    error.name = "AbortError";
    const result = classifyError(error);
    expect(result.exitCode).toBe(EXIT_FAILURE);
  });

  it("maps Node system errors from fetch cause chain", () => {
    const cause = Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" });
    const error = Object.assign(new TypeError("fetch failed"), { cause });
    const result = classifyError(error);
    expect(result.exitCode).toBe(EXIT_FAILURE);
    expect(result.message).toContain("ECONNREFUSED");
  });

  it("maps Node system errors with direct code", () => {
    const error = Object.assign(new Error("lookup failed"), { code: "ENOTFOUND" });
    const result = classifyError(error);
    expect(result.exitCode).toBe(EXIT_FAILURE);
    expect(result.message).toContain("ENOTFOUND");
  });

  it("maps generic errors to exit code 1", () => {
    const result = classifyError(new Error("something broke"));
    expect(result.exitCode).toBe(EXIT_FAILURE);
    expect(result.message).toBe("something broke");
  });

  it("maps non-Error values to exit code 1", () => {
    expect(classifyError(null).exitCode).toBe(EXIT_FAILURE);
    expect(classifyError(undefined).exitCode).toBe(EXIT_FAILURE);
    expect(classifyError("string").exitCode).toBe(EXIT_FAILURE);
    expect(classifyError(42).exitCode).toBe(EXIT_FAILURE);
  });
});

describe("apiErrorCodeLabel", () => {
  it("labels all stable API error codes", () => {
    expect(apiErrorCodeLabel("bad_request")).toBe("bad request");
    expect(apiErrorCodeLabel("invalid_target")).toBe("invalid target");
    expect(apiErrorCodeLabel("target_blocked")).toBe("target blocked");
    expect(apiErrorCodeLabel("rate_limited")).toBe("rate limited");
    expect(apiErrorCodeLabel("upstream_error")).toBe("upstream error");
    expect(apiErrorCodeLabel("timeout")).toBe("timeout");
    expect(apiErrorCodeLabel("network_error")).toBe("network error");
  });

  it("passes through unknown codes", () => {
    expect(apiErrorCodeLabel("custom_code")).toBe("custom_code");
  });
});

describe("terminal summaries", () => {
  it("keeps meaningful false and zero values and hides absent fields", () => {
    const output = formatResult({ ipv4: "8.8.8.8", proxy: false, ipv6: null }, "ip", "dns.google");
    expect(output).toContain("IP  dns.google");
    expect(output).toMatch(/Proxy signal +no/);
    expect(output).not.toContain("IPv6");
    expect(output).not.toContain("\x1b");
    expect(formatResult({ score: 0 }, "reputation")).toContain("0/100");
  });

  it("uses zone notation for DNS and retains partial failures", () => {
    const output = formatResult({
      records: [
        { type: "MX", value: { exchange: "", priority: 0 } },
        { type: "TXT", value: ["one", "two"] },
      ],
      recordErrors: [{ type: "AAAA", error: "ETIMEOUT" }],
    }, "dns");
    expect(output).toMatch(/MX +0 \./);
    expect(output).toContain("onetwo");
    expect(output).toMatch(/AAAA +ETIMEOUT/);
  });

  it("keeps warnings and source information without dumping raw records", () => {
    expect(formatResult({ warnings: ["Limited results"] }, "asn")).toContain("Limited results");
    const result = formatResult({ server: "rdap.org", raw: "long record", summary: { created: "1992" } }, "whois");
    expect(result).toContain("1992");
    expect(result).not.toContain("long record");
    expect(formatResult({ reachable: false }, "cdn")).toContain("unreachable");
  });

  it("distinguishes partial checks and unsuccessful probes", () => {
    for (const messageKey of ["udp_sent", "eb_no_http"]) {
      expect(formatResult({ ok: true, messageKey }, "ping")).toContain("No response");
    }
    const result = formatResult({ ok: false, latencyMs: 0 }, "ping", "example.com", true);
    expect(result).toContain("Failed");
    expect(result).toContain("0 ms");
    expect(result).toContain("\x1b[");
  });

  it("wraps long messages and removes terminal controls only from human output", () => {
    const data = { message: "\x1b[31mfirst line\nsecond line\x1b[0m" };
    const result = formatResult(data, "ping", "test", false, 24);
    expect(result).toMatch(/first line\n +second line/);
    expect(result).not.toContain("\x1b");
    expect(JSON.parse(formatJsonResult(data))).toEqual(data);
  });

  it("shows relevant options and runnable examples for each command", () => {
    for (const command of COMMANDS) {
      const text = buildHelpText("1", command);
      expect(text).toContain(command.usage);
      expect(text.includes("--probe-timeout")).toBe(command.name === "ping");
      expect(() => command.buildRequest(parseArgs([command.name, ...command.example.split(" ")]))).not.toThrow();
    }
  });

  it("rejects typos, misplaced flags and missing option values", () => {
    for (const args of [["dns", "--jsno"], ["ip", "--port", "443"], ["ping", "--mode"], ["--json=no"]]) {
      expect(() => parseArgs(args)).toThrow(UsageError);
    }
  });
});
