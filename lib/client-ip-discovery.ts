export type ClientIpProviderId = "ipify" | "aws-check-ip";

export type ClientIpDiscoveryResult = {
  ip: string;
  version: 4 | 6;
  source: ClientIpProviderId;
};

type ClientIpProvider = {
  id: ClientIpProviderId;
  url: string;
  /** Address families the endpoint can report for a dual-stack visitor. */
  versions: readonly (4 | 6)[];
  parse: (response: Response) => Promise<string | null>;
};

type DiscoverClientIpOptions = {
  preferredVersion?: 4 | 6;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  /** Stops every remaining provider request (e.g. when the page unmounts). */
  signal?: AbortSignal;
};

export type LocalIpCheck = {
  ip: string | null;
  source: string;
  version?: 4 | 6;
};

export type IpDisplayInput = {
  ipv4: string | null;
  ipv6: string | null;
  ipSources?: {
    ipv4?: string;
    ipv6?: string;
  };
  localIpChecks?: LocalIpCheck[];
};

export type ResolvedIpDisplay = {
  ipv4: { ip: string; source: string; isFallback: boolean } | null;
  ipv6: { ip: string; source: string; isFallback: boolean } | null;
};

const CLIENT_IP_PROVIDERS: ClientIpProvider[] = [
  {
    id: "ipify",
    url: "https://api64.ipify.org?format=json",
    versions: [4, 6],
    parse: async (response) => {
      const json = (await response.json()) as { ip?: unknown };
      return typeof json.ip === "string" ? json.ip.trim() : null;
    },
  },
  {
    id: "aws-check-ip",
    url: "https://checkip.amazonaws.com",
    // The hostname has no AAAA record, so it can never return an IPv6 address.
    versions: [4],
    parse: async (response) => (await response.text()).trim(),
  },
];

export function getIpVersion(ip: string | null | undefined): 4 | 6 | null {
  if (!ip) return null;
  const normalized = ip.trim();

  if (isPlausibleIpv4(normalized)) return 4;
  if (isPlausibleIpv6(normalized)) return 6;

  return null;
}

export function resolveDisplayIps(
  data: IpDisplayInput,
  externalIpv4: ClientIpDiscoveryResult | null = null,
  externalIpv6: ClientIpDiscoveryResult | null = null,
): ResolvedIpDisplay {
  const primaryIpv4 = normalizeIp(data.ipv4, 4);
  const localIpv4 = data.localIpChecks?.find(
    (check) => normalizeIp(check.ip, 4) !== null,
  );
  const fallbackLocalIpv4 = normalizeIp(localIpv4?.ip, 4);
  const fallbackExternalIpv4 = normalizeIp(externalIpv4?.ip, 4);

  const primaryIpv6 = normalizeIp(data.ipv6, 6);
  const fallbackExternalIpv6 = normalizeIp(externalIpv6?.ip, 6);

  return {
    ipv4: primaryIpv4
      ? {
          ip: primaryIpv4,
          source: data.ipSources?.ipv4 || "api-ip-primary",
          isFallback: false,
        }
      : fallbackLocalIpv4
        ? {
            ip: fallbackLocalIpv4,
            source: localIpv4?.source || "local-ip-check",
            isFallback: true,
          }
        : fallbackExternalIpv4 && externalIpv4
          ? {
              ip: fallbackExternalIpv4,
              source: externalIpv4.source,
              isFallback: true,
            }
          : null,
    ipv6: primaryIpv6
      ? {
          ip: primaryIpv6,
          source: data.ipSources?.ipv6 || "api-ip-primary",
          isFallback: false,
        }
      : fallbackExternalIpv6 && externalIpv6
        ? {
            ip: fallbackExternalIpv6,
            source: externalIpv6.source,
            isFallback: true,
          }
        : null,
  };
}

/**
 * Whether the visitor view should run the third-party IPv6 discovery for the
 * given /api/ip data. False while the data is still loading (null) and when
 * the API already returned an IPv6 address: resolveDisplayIps() gives that
 * address unconditional precedence, so the discovery result would be
 * discarded and the request is pure waste.
 */
export function shouldDiscoverClientIpv6(data: IpDisplayInput | null): boolean {
  if (!data) return false;
  return resolveDisplayIps(data).ipv6 === null;
}

export async function discoverClientIp({
  preferredVersion,
  timeoutMs = 2_800,
  fetchImpl = fetch,
  signal,
}: DiscoverClientIpOptions = {}): Promise<ClientIpDiscoveryResult | null> {
  const providers = CLIENT_IP_PROVIDERS.filter(
    (provider) => !preferredVersion || provider.versions.includes(preferredVersion),
  );

  for (const provider of providers) {
    if (signal?.aborted) return null;
    const result = await tryProvider(provider, timeoutMs, fetchImpl, signal);

    if (!result) continue;
    if (preferredVersion && result.version !== preferredVersion) continue;

    return result;
  }

  return null;
}

async function tryProvider(
  provider: ClientIpProvider,
  timeoutMs: number,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
): Promise<ClientIpDiscoveryResult | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const abortFromCaller = () => controller.abort();
  signal?.addEventListener("abort", abortFromCaller, { once: true });

  try {
    const response = await fetchImpl(provider.url, {
      cache: "no-store",
      // These services only need the request, not which site it came from.
      referrerPolicy: "no-referrer",
      signal: controller.signal,
    });

    if (!response.ok) {
      // Release the failed response's connection before trying the next provider.
      void response.body?.cancel().catch(() => {});
      return null;
    }

    const ip = await provider.parse(response);
    const version = getIpVersion(ip);
    if (!ip || !version) return null;

    return { ip: ip.trim(), version, source: provider.id };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abortFromCaller);
  }
}

function normalizeIp(ip: string | null | undefined, version: 4 | 6) {
  const normalized = ip?.trim();
  return normalized && getIpVersion(normalized) === version ? normalized : null;
}

function isPlausibleIpv4(ip: string) {
  const parts = ip.split(".");
  return (
    parts.length === 4 &&
    parts.every((part) => {
      if (!/^\d{1,3}$/.test(part)) return false;
      const value = Number(part);
      return value >= 0 && value <= 255 && String(value) === part;
    })
  );
}

function isPlausibleIpv6(ip: string) {
  if (!ip.includes(":")) return false;
  if (!/^[0-9a-fA-F:.]+$/.test(ip)) return false;

  const v4Tail = ip.match(/^(.*:)(\d{1,3}(?:\.\d{1,3}){3})$/);
  let address = ip;
  if (v4Tail) {
    if (!isPlausibleIpv4(v4Tail[2])) return false;
    address = `${v4Tail[1]}0:0`;
  }
  if (address.includes(":::")) return false;

  const doubleColonCount = (address.match(/::/g) || []).length;
  if (doubleColonCount > 1) return false;

  const groups = address.split(":").filter(Boolean);
  // "::" alone is a valid all-zero address.
  if (groups.length === 0) return doubleColonCount === 1;
  if (groups.length > 8) return false;
  if (doubleColonCount === 0 && groups.length !== 8) return false;

  return groups.every((group) => /^[0-9a-fA-F]{1,4}$/.test(group));
}
