import { stripVTControlCharacters, styleText } from "node:util";
import { formatDnsRecordValue } from "../lib/dns-records.ts";
import { COMMANDS, type CommandSpec } from "./commands.ts";
import { DEFAULT_BASE_URL, DEFAULT_TIMEOUT_MS } from "./args.ts";

export function toJson(data: unknown): string {
  return JSON.stringify(data, null, 2);
}

export const formatJsonResult = toJson;

type Fields = Record<string, unknown>;
type Tone = "cyan" | "bold" | "green" | "yellow" | "dim";
type Row = [label: string, value: unknown, tone?: Tone];

function fields(value: unknown): Fields {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Fields : {};
}

// Remote values must never control the terminal or introduce fake output rows.
export function plain(value: unknown): string {
  if (Array.isArray(value)) return value.map(plain).filter(Boolean).join(", ");
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (typeof value !== "string" && typeof value !== "number") return "";
  return stripVTControlCharacters(String(value)).replace(/\p{Cc}/gu, " ").trim();
}

function paint(text: string, tone?: Tone, color = false) {
  return color && tone ? styleText(tone, text, { validateStream: false }) : text;
}

function resultRows(command: string, d: Fields): Row[] {
  switch (command) {
    case "ip":
      return [
        ["IPv4", d.ipv4], ["IPv6", d.ipv6], ["Reverse DNS", d.reverse],
        ["Location", [d.city, d.regionName || d.region, d.country]], ["Time zone", d.timezone],
        ["Organization", d.org], ["ISP", d.isp], ["Network", d.as],
        ["Connection", d.connectionType], ["Hosting", d.hosting],
        ["Proxy signal", d.proxy], ["Mobile", d.mobile],
      ];
    case "dns": {
      const rows: Row[] = [];
      if (Array.isArray(d.records)) {
        for (const record of d.records) {
          const { type, value } = fields(record);
          if (typeof type === "string") rows.push([plain(type), formatDnsRecordValue({ type, value })]);
        }
      }
      if (!rows.length) rows.push(["Records", "None returned"]);
      rows.push(["Lookup", d.lookupError || d.lookupErrorCode, "yellow"]);
      if (Array.isArray(d.recordErrors)) {
        for (const error of d.recordErrors) {
          const { type, error: code } = fields(error);
          rows.push([plain(type), code, "yellow"]);
        }
      }
      return rows;
    }
    case "ping": {
      const partial = d.messageKey === "udp_sent" || d.messageKey === "eb_no_http";
      const status = partial ? "No response" : d.ok === true ? "Passed" : d.ok === false ? "Failed" : "";
      return [
        ["Result", status, d.ok && !partial ? "green" : "yellow"],
        ["Mode", d.mode === "eb" ? "HTTP endpoint" : plain(d.mode).toUpperCase()], ["Port", d.port],
        ["Remote IP", fields(d.details).remoteAddress],
        ["Latency", typeof d.latencyMs === "number" ? `${d.latencyMs} ms` : ""],
        ["Details", d.message],
      ];
    }
    case "whois": {
      const s = fields(d.summary);
      return [
        ["Server", d.server], ["Registrar", s.registrar], ["Created", s.created],
        ["Updated", s.updated], ["Expires", s.expires], ["Status", s.status],
        ["Nameservers", s.nameservers],
        ["Source", d.noteCode === "iana_only" ? "IANA only" : d.noteCode === "rdap_fallback" ? "RDAP fallback" : ""],
      ];
    }
    case "asn": {
      const warnings = Array.isArray(d.warnings) ? d.warnings : [];
      return [
        ["Profile", d.found === false ? "Not found" : d.name], ["Country", d.country],
        ["Registry", d.registry], ["Allocated", d.allocated], ["Domain", d.domain],
        ["IPv4 prefixes", d.prefixes4Total], ["IPv6 prefixes", d.prefixes6Total],
        ["Peers", d.peersTotal], ["Upstreams", d.upstreamsTotal], ["Downstreams", d.downstreamsTotal],
        ...warnings.map((warning): Row => ["Warning", warning, "yellow"]),
      ];
    }
    case "cdn":
      return [
        ["Provider", d.reachable === false ? "Unknown (unreachable)" : d.detectedCdn || "None detected"],
        ["Confidence", d.confidence], ["HTTP status", d.status], ["Reason", d.reason],
        ["Signals", d.matchedSignals], ["CNAME chain", d.cnameChain], ["Addresses", d.resolvedIps],
      ];
    case "reputation": {
      const coverage = fields(d.coverage);
      return [
        ["Risk level", d.level], ["Score", typeof d.score === "number" ? `${d.score}/100` : ""], ["Assessment", plain(d.headline).replaceAll("_", " ")],
        ["Threats", d.threatCategories], ["Mail", d.mailCategories], ["Context", d.contextCategories],
        ["Checked", coverage.checkedCount], ["Matched", coverage.matchedCount],
        ["Unavailable", coverage.unavailableCount], ["Skipped", coverage.skippedCount],
        ["Checked at", d.checkedAt],
      ];
    }
    default:
      return [];
  }
}

export function formatResult(data: unknown, command = "", target = "", color = false, width = 80): string {
  if (data == null) return "(no data)";
  if (typeof data !== "object") return typeof data === "string" ? plain(data) : String(data);
  const d = fields(data);
  const rows = resultRows(command, d).filter(([, value]) => plain(value));
  if (!rows.length) return toJson(data);

  const labelWidth = Math.max(...rows.map(([label]) => label.length)) + 2;
  const indent = " ".repeat(labelWidth + 2);
  const subject = plain(d.target || d.asn || d.ip || target);
  const lines = [`  ${paint(command.toUpperCase(), "cyan", color)}  ${paint(subject, "bold", color)}`, ""];
  for (const [label, value, tone] of rows) {
    const prefix = paint(label.padEnd(labelWidth), "dim", color);
    const wrapped: string[] = [];
    let line = "";
    for (const word of plain(value).split(" ")) {
      if (line && line.length + word.length + 1 > width - indent.length) {
        wrapped.push(line);
        line = "";
      }
      line += (line ? " " : "") + word;
    }
    wrapped.push(line);
    lines.push(`  ${prefix}${paint(wrapped.join("\n" + indent), tone, color)}`);
  }
  return lines.join("\n");
}

export function buildHelpText(version: string, command?: CommandSpec, color = false): string {
  const title = (text: string) => paint(text, "cyan", color);
  const lines = [`  ${title("ip-info-leunos")}  ${version}`, ""];
  if (command) {
    lines.push(`  pnpm cli ${command.usage}`, `  ${command.summary}`);
    if (command.name === "ping") {
      lines.push("", title("  Ping options"),
        "    --port <port>         Required, 1–65535",
        "    --mode <mode>         tcp (default), udp or eb (HTTP endpoint)",
        "    --probe-timeout <ms>  Server probe, 500–10000 (default 3000)");
    }
  } else {
    lines.push("  pnpm cli <command> <target> [options]", "", title("  Commands"));
    for (const cmd of COMMANDS) lines.push(`    ${paint(cmd.name.padEnd(13), "bold", color)}${cmd.summary}`);
  }
  lines.push("", title("  Global options"),
    `    --base-url <url>  API server (default ${DEFAULT_BASE_URL})`,
    `    --timeout <ms>    Request deadline (default ${DEFAULT_TIMEOUT_MS})`,
    "    --json            Full response data for scripts",
    "    --help            Show help for the CLI or a command",
    "    --version         Print version", "", title("  Examples"));
  const lookup = command ? `${command.name} ${command.example}` : "dns example.com";
  lines.push(`    pnpm cli ${lookup}`, `    pnpm -s cli ${lookup} --json`);
  if (!command) lines.push("    pnpm cli ping --help");
  lines.push("", "  Exit codes    0 success   1 request failed   2 invalid usage");
  return lines.join("\n");
}
