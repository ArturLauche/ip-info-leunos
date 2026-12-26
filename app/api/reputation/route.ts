import { z } from "zod";
import { apiError, apiOk, apiValidationError } from "@/lib/api/response";
import { enforceRateLimit } from "@/lib/api/rate-limit";
import {
  assertPublicIpAddress,
  isIPv4Address,
  TargetValidationError,
} from "@/lib/network/target";
import { collectReputation } from "@/lib/reputation/query";
import { aggregateReputation } from "@/lib/reputation/scoring";
import { parseLocaleCookie, resolveLocale } from "@/lib/locale-config";
import { toIpApiLanguage } from "@/lib/providers/ip-api";
import { createSingleFlight } from "@/lib/single-flight";
import { createTtlCache } from "@/lib/ttl-cache";
import { getReputationSource, type ReputationSummary, type SourceStatus } from "@/lib/reputation/model";

export const runtime = "nodejs";

const reputationQuerySchema = z.object({
  ip: z.string().trim().min(1).max(64),
});

const responseCache = createTtlCache<ReputationSummary>({
  ttlMs: 10 * 60_000,
  maxEntries: 512,
});

type ReputationOutcome =
  | { ok: true; summary: ReputationSummary }
  | { ok: false; sources: Array<{ id: string; status: SourceStatus }> };

// One lookup fans out to about a dozen upstream services; concurrent requests
// for the same address share that work instead of multiplying it. That includes
// a total outage: waiters get the same 502 for the same moment, but it is never
// cached, so the next request runs a fresh fan-out.
const reputationFlights = createSingleFlight<ReputationOutcome>();

const CHECKED_STATUSES: ReadonlySet<SourceStatus> = new Set([
  "clean",
  "matched",
  "policy_listed",
  "available",
]);

const UNAVAILABLE_STATUSES: ReadonlySet<SourceStatus> = new Set([
  "unavailable",
  "rate_limited",
  "resolver_blocked",
]);

const SKIPPED_STATUSES: ReadonlySet<SourceStatus> = new Set([
  "not_configured",
  "unsupported",
]);

function configFingerprint(): string {
  return [
    Boolean(process.env.ABUSEIPDB_API_KEY?.trim()),
    Boolean(process.env.GREYNOISE_API_KEY?.trim()),
    Boolean(process.env.HTTPBL_ACCESS_KEY?.trim()),
    Boolean(process.env.THREATFOX_AUTH_KEY?.trim()),
  ].join(",");
}

export async function GET(request: Request) {
  const limited = enforceRateLimit(request, "reputation", {
    limit: 20,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const parsedQuery = reputationQuerySchema.safeParse({
    ip: searchParams.get("ip"),
  });

  if (!parsedQuery.success) {
    return apiValidationError(parsedQuery.error);
  }

  let ip: string;

  try {
    ip = assertPublicIpAddress(parsedQuery.data.ip);
  } catch (error) {
    if (error instanceof TargetValidationError) {
      return apiError(error.code, error.message, error.status, error.details);
    }
    return apiError(
      "invalid_target",
      "Please provide a valid public IP address.",
      400,
    );
  }

  const family: 4 | 6 = isIPv4Address(ip) ? 4 : 6;
  const language = resolveLocale(
    request.headers.get("accept-language"),
    parseLocaleCookie(request.headers.get("cookie")),
  );
  // Only the ip-api geo slice is language sensitive, and ip-api collapses most
  // UI locales onto a handful of upstream languages. Keying the whole summary
  // cache by the raw UI locale would re-run DNSBL, AbuseIPDB and ThreatFox for
  // every language switch and burn the same quotas for identical answers.
  const cacheKey = `${ip}:${toIpApiLanguage(language)}:${configFingerprint()}`;

  const cached = responseCache.get(cacheKey);
  if (cached) return apiOk(cached);

  const outcome = await reputationFlights.run(cacheKey, () =>
    computeReputation(ip, family, language, cacheKey),
  );

  if (!outcome.ok) {
    return apiError(
      "upstream_error",
      "Reputation sources are currently unavailable.",
      502,
      { sources: outcome.sources },
    );
  }

  return apiOk(outcome.summary);
}

async function computeReputation(
  ip: string,
  family: 4 | 6,
  language: ReturnType<typeof resolveLocale>,
  cacheKey: string,
): Promise<ReputationOutcome> {
  const { sources, evidence, geo, network, networkContext } =
    await collectReputation(ip, family, language);

  const checkedSources = sources.filter((source) =>
    CHECKED_STATUSES.has(source.status),
  );
  // One completed reputation check can support a partial report. Coverage
  // counts expose gaps; network metadata alone cannot substantiate a score.
  if (!checkedSources.some((source) => {
    const definition = getReputationSource(source.id);
    return definition && definition.kind !== "metadata";
  })) {
    return {
      ok: false,
      sources: sources.map((source) => ({
        id: source.id,
        status: source.status,
      })),
    };
  }

  const aggregated = aggregateReputation(evidence);

  const summary: ReputationSummary = {
    ip,
    score: aggregated.score,
    rawScore: aggregated.rawScore,
    level: aggregated.level,
    headline: aggregated.headline,
    evidence: aggregated.evidence,
    contributions: aggregated.contributions,
    threatCategories: aggregated.threatCategories,
    mailCategories: aggregated.mailCategories,
    contextCategories: aggregated.contextCategories,
    networkContext,
    sources,
    coverage: {
      checkedCount: checkedSources.length,
      matchedCount: sources.filter((source) => source.status === "matched")
        .length,
      policyCount: sources.filter(
        (source) =>
          source.status === "policy_listed" || source.status === "available",
      ).length,
      cleanCount: sources.filter((source) => source.status === "clean").length,
      unavailableCount: sources.filter((source) =>
        UNAVAILABLE_STATUSES.has(source.status),
      ).length,
      skippedCount: sources.filter((source) =>
        SKIPPED_STATUSES.has(source.status),
      ).length,
    },
    geo,
    network,
    checkedAt: new Date().toISOString(),
  };

  responseCache.set(cacheKey, summary);

  return { ok: true, summary };
}
