"use client";

import { readApiResponse } from "@/lib/api/client";
import { getApiErrorMessage, isRetryableLookupError } from "@/lib/api/error-message";
import type { ToolTranslation } from "@/lib/tool-i18n";
import type { UiCopy } from "@/lib/ui-copy";
import { formatTemplate } from "@/lib/format";
import type {
  PingMessageKey,
  PingMessageParams,
} from "@/lib/network/database-probes";
import { cn } from "@/lib/utils";
import {
  buildPingHref,
  buildPingRequest,
  defaultPingPort,
  DB_DEFAULT_PORTS,
  type DatabaseType,
  type PingMode,
} from "@/lib/ping";
import { EmptyState } from "@/components/empty-state";
import { CopyButton } from "@/components/copy-button";
import { ErrorPanel } from "@/components/error-panel";
import { useI18n } from "@/components/i18n-provider";
import { LiveRegion } from "@/components/live-region";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSegmentHighlight } from "@/hooks/use-segment-highlight";
import { useRouter } from "next/navigation";
import { FormEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import {
  CircleCheck,
  Loader2,
  LockKeyhole,
  Radar,
  ServerCrash,
  Timer,
} from "lucide-react";

interface PingResult {
  ok: boolean;
  mode: PingMode;
  target: string;
  port: number;
  latencyMs: number;
  message: string;
  messageKey?: PingMessageKey;
  messageParams?: PingMessageParams;
  details?: Record<string, unknown>;
}

function formatPingMessage(
  result: PingResult,
  t: ToolTranslation,
  ui: UiCopy,
): string {
  const params = result.messageParams ?? {};
  // The API reports the display name ("Generic"); match case-insensitively so
  // the localized label replaces it instead of leaking the English display name.
  const database =
    typeof params.database === "string" &&
    params.database.trim().toLowerCase() === "generic"
      ? ui.pingDatabaseGeneric
      : (params.database ?? "");
  switch (result.messageKey) {
    case "tcp_ok":
      return t.pingResultTcpOk;
    case "tcp_timeout":
      return formatTemplate(t.pingResultTcpTimeout, {
        timeoutMs: params.timeoutMs ?? "",
      });
    case "tcp_failed":
      return formatTemplate(t.pingResultTcpFailed, {
        error: params.error ?? "",
      });
    case "udp_sent":
      return formatTemplate(t.pingResultUdpSent, {
        timeoutMs: params.timeoutMs ?? "",
      });
    case "udp_response":
      return formatTemplate(t.pingResultUdpResponse, {
        from: params.from ?? "",
        bytes: params.bytes ?? "",
      });
    case "udp_failed":
      return formatTemplate(t.pingResultUdpFailed, {
        error: params.error ?? "",
      });
    case "eb_http_ok":
      return formatTemplate(t.pingResultEbHttpOk, {
        scheme: params.scheme ?? "",
        status: params.status ?? "",
      });
    case "eb_no_http":
      return t.pingResultEbNoHttp;
    case "eb_tcp_failed":
      return formatTemplate(t.pingResultEbTcpFailed, {
        error: params.error ?? "",
      });
    case "db_connect_failed":
      return formatTemplate(t.pingResultDbConnectFailed, {
        database,
        error: params.error ?? "",
      });
    case "db_protocol_ok":
      return formatTemplate(t.pingResultDbProtocolOk, { database });
    case "db_protocol_failed":
      return formatTemplate(t.pingResultDbProtocolFailed, {
        database,
        error: params.error ?? "",
      });
    case "db_tcp_ok":
      return formatTemplate(t.pingResultDbTcpOk, { database });
    case "db_auth_unsupported":
      return formatTemplate(t.pingResultDbAuthUnsupported, { database });
    case "db_auth_ok":
      return t.pingResultDbAuthOk;
    case "db_auth_failed":
      return formatTemplate(t.pingResultDbAuthFailed, {
        error: params.error ?? "",
      });
    default:
      return ui.pingResultUnknown;
  }
}

const PING_MODES: PingMode[] = ["tcp", "udp", "eb", "database"];

const DATABASE_OPTIONS: Array<{ value: DatabaseType; label: string }> = [
  { value: "postgres", label: "PostgreSQL" },
  { value: "mysql", label: "MySQL" },
  { value: "redis", label: "Redis" },
  { value: "mongodb", label: "MongoDB" },
  { value: "mssql", label: "MS SQL Server" },
  { value: "generic", label: "TCP" },
];

const getDatabaseOptionDetail = (value: DatabaseType, ui: UiCopy) => {
  const defaultPort = DB_DEFAULT_PORTS[value];
  if (defaultPort) return `${defaultPort} / TCP`;
  return ui.pingCustomPort;
};

interface PingCheckerProps {
  initialTarget?: string;
  initialPort?: string;
  initialMode?: PingMode;
  initialDatabaseType?: DatabaseType;
}

function databaseDestination(
  mode: PingMode,
  target: string,
  port: string,
  databaseType: DatabaseType,
) {
  return mode === "database"
    ? JSON.stringify([target.trim(), Number(port), databaseType])
    : null;
}

export function PingChecker({
  initialTarget = "example.com",
  initialPort = "80",
  initialMode = "tcp",
  initialDatabaseType = "postgres",
}: PingCheckerProps) {
  const router = useRouter();
  const [mode, setMode] = useState<PingMode>(initialMode);
  const [databaseType, setDatabaseType] = useState<DatabaseType>(initialDatabaseType);
  const [target, setTarget] = useState(initialTarget);
  const [port, setPort] = useState(initialPort);
  const portEdited = useRef(
    initialPort !== defaultPingPort(initialMode, initialDatabaseType),
  );
  const [timeoutMs, setTimeoutMs] = useState("3000");
  const [useAuth, setUseAuth] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [database, setDatabase] = useState("");
  const authDestination = useRef<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [thrownError, setThrownError] = useState<{ value: unknown } | null>(null);
  const [result, setResult] = useState<PingResult | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const requestSeq = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    return () => {
      requestSeq.current += 1;
      abortRef.current?.abort();
    };
  }, []);
  // Values we last pushed into the URL ourselves via router.replace on submit.
  // Lets the sync effect distinguish our own URL update (which must not cancel
  // the in-flight request) from external navigation (command palette, links).
  const selfSubmitted = useRef<string | null>(null);
  const initialHref = buildPingHref({
    mode: initialMode,
    target: initialTarget,
    port: initialPort,
    databaseType: initialDatabaseType,
  });
  const { tool: t, ui, core } = useI18n();
  // Derived from the raw error on every render so the message follows locale
  // switches made while it is on screen (same pattern as useToolLookup).
  const error = thrownError
    ? getApiErrorMessage(thrownError.value, t, t.pingNetworkError)
    : null;
  const isDatabase = mode === "database";
  const destination = databaseDestination(mode, target, port, databaseType);

  // Keep the binding while auth is switched off, since the fields are retained
  // for reuse on the same destination. A committed change clears them too.
  const commitDestination = useCallback((nextDestination: string | null) => {
    if (authDestination.current === null) return false;
    if (authDestination.current === nextDestination) return true;

    authDestination.current = null;
    setUseAuth(false);
    setUsername("");
    setPassword("");
    setDatabase("");
    return false;
  }, []);

  // Sync the URL-backed fields when they change on the same route (e.g. the
  // command palette navigating /ping → /ping?target=…); the component stays
  // mounted, so prop changes would otherwise be ignored. Also invalidate any
  // in-flight request and clear stale output so an old result can't linger or
  // land after the target changed.
  useEffect(() => {
    const self = selfSubmitted.current;
    selfSubmitted.current = null;
    if (self === initialHref) {
      // This prop change is the echo of our own submit — keep the request alive.
      return;
    }

    // External navigation: abort the obsolete request before invalidating
    // its sequence guard so it stops consuming server time after discard.
    abortRef.current?.abort();
    commitDestination(
      databaseDestination(initialMode, initialTarget, initialPort, initialDatabaseType),
    );
    setTarget(initialTarget);
    setPort(initialPort);
    portEdited.current =
      initialPort !== defaultPingPort(initialMode, initialDatabaseType);
    setMode(initialMode);
    setDatabaseType(initialDatabaseType);
    requestSeq.current += 1;
    setLoading(false);
    setThrownError(null);
    setResult(null);
  }, [initialTarget, initialPort, initialMode, initialDatabaseType, initialHref, commitDestination]);

  const modeLabels: Record<PingMode, string> = {
    tcp: "TCP",
    udp: "UDP",
    eb: "EB",
    database: t.pingModeDatabase,
  };

  const modeHelpers: Record<PingMode, string> = {
    tcp: t.pingModeHelperTcp,
    udp: t.pingModeHelperUdp,
    eb: t.pingModeHelperEb,
    database: t.pingModeHelperDatabase,
  };

  const onModeChange = (nextMode: PingMode) => {
    setMode(nextMode);

    let nextPort = port;
    if (!portEdited.current || !port.trim()) {
      nextPort = defaultPingPort(nextMode, databaseType);
      setPort(nextPort);
      portEdited.current = false;
    }
    commitDestination(databaseDestination(nextMode, target, nextPort, databaseType));
  };

  const onDatabaseTypeChange = (nextType: DatabaseType) => {
    setDatabaseType(nextType);
    let nextPort = port;
    if (mode === "database" && (!portEdited.current || !port.trim())) {
      nextPort = defaultPingPort("database", nextType);
      setPort(nextPort);
      portEdited.current = false;
    }
    commitDestination(databaseDestination(mode, target, nextPort, nextType));
  };

  const onAuthChange = (enabled: boolean) => {
    if (enabled) {
      commitDestination(destination);
      authDestination.current = destination;
    }
    setUseAuth(enabled);
  };

  const cancel = () => {
    requestSeq.current += 1;
    abortRef.current?.abort();
    setLoading(false);
    setThrownError(null);
    setResult(null);
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;

    // Implicit submission (Enter) can happen before either input blurs.
    const authMatchesDestination = commitDestination(destination);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++requestSeq.current;
    setLoading(true);
    setThrownError(null);
    setResult(null);
    setShowDetails(false);

    const href = buildPingHref({ mode, target, port, databaseType });
    // A replacement with the same props cannot produce a sync effect.
    selfSubmitted.current = href === initialHref ? null : href;
    router.replace(href, { scroll: false });

    try {
      const response = await fetch("/api/ping", {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify(
          buildPingRequest({
            mode,
            target,
            port,
            timeoutMs,
            databaseType,
            useAuth: useAuth && authMatchesDestination,
            username,
            password,
            database,
          }),
        ),
      });

      const data = await readApiResponse<PingResult>(response);
      if (!controller.signal.aborted && seq === requestSeq.current)
        setResult(data);
    } catch (checkError) {
      if (controller.signal.aborted) {
        return;
      }
      // Map by error code during render (see `error` above), so rate limits
      // and validation failures show translated messages instead of the raw
      // backend string, in the language currently on screen.
      if (seq === requestSeq.current) setThrownError({ value: checkError });
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  };

  return (
    <div className="flex w-full flex-col gap-4">
      <LiveRegion>
        {result
          ? `${result.ok ? t.pingStatusSuccess : t.pingStatusFailed}: ${result.target}:${result.port}`
          : undefined}
      </LiveRegion>
      <form ref={formRef} onSubmit={onSubmit} autoComplete="off">
        <Card className="gap-0 overflow-hidden py-0">
          <div className="flex flex-col p-4 sm:p-5">
            <div className="flex flex-col gap-5">
              <div>
                <div className="flex flex-col gap-2.5">
                  <Label id="ping-mode-label">{t.pingTestMode}</Label>
                  <PingModeTabs
                    mode={mode}
                    labels={modeLabels}
                    helpers={modeHelpers}
                    onModeChange={onModeChange}
                  />
                </div>
                <ModeExpand open={isDatabase}>
                  <div className="flex flex-col gap-2 pt-5">
                    <Label htmlFor="ping-db-type">{t.pingDatabaseType}</Label>
                    <Select
                      value={databaseType}
                      onValueChange={(value) =>
                        onDatabaseTypeChange(value as DatabaseType)
                      }
                    >
                      <SelectTrigger id="ping-db-type" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {DATABASE_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            <span className="font-medium">
                              {option.value === "generic"
                                ? ui.pingDatabaseGeneric
                                : option.label}
                            </span>
                            <span className="app-select-detail text-muted-foreground">
                              {getDatabaseOptionDetail(option.value, ui)}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </ModeExpand>
              </div>

              <div className="app-ping-fields grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="ping-target">{t.pingTargetHost}</Label>
                  <Input
                    id="ping-target"
                    name="target"
                    required
                    maxLength={253}
                    autoCapitalize="off"
                    value={target}
                    onChange={(event) => setTarget(event.target.value)}
                    onBlur={() => commitDestination(destination)}
                    placeholder="example.com"
                    autoComplete="off"
                    spellCheck={false}
                    className="font-mono"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="ping-port">{t.pingPort}</Label>
                  <Input
                    id="ping-port"
                    name="port"
                    type="number"
                    min={1}
                    max={65535}
                    step={1}
                    required
                    value={port}
                    // Pasting the current preset still counts as an explicit choice.
                    onInput={() => {
                      portEdited.current = true;
                    }}
                    onChange={(event) => setPort(event.target.value)}
                    onBlur={() => commitDestination(destination)}
                    placeholder="443"
                    inputMode="numeric"
                    className="font-mono"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="ping-timeout">{t.pingTimeout}</Label>
                  <Input
                    id="ping-timeout"
                    name="timeoutMs"
                    type="number"
                    min={500}
                    max={10000}
                    step={1}
                    required
                    value={timeoutMs}
                    onChange={(event) => setTimeoutMs(event.target.value)}
                    placeholder="3000"
                    inputMode="numeric"
                    className="font-mono"
                  />
                </div>
              </div>
            </div>

            <ModeExpand open={isDatabase}>
              <div className="pt-5">
                <div className="app-ping-auth-toggle flex items-center justify-between gap-3 border-t pt-4">
                  <Label
                    htmlFor="ping-use-auth"
                    className="flex min-w-0 cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground [overflow-wrap:anywhere]"
                  >
                    <LockKeyhole
                      className={cn(
                        "size-4 transition-colors duration-(--motion-base) ease-[var(--ease-smooth)]",
                        useAuth ? "text-primary" : "text-muted-foreground",
                      )}
                    />
                    {t.pingUseAuth}
                  </Label>
                  <span className="relative inline-block shrink-0 leading-none">
                    <Switch
                      id="ping-use-auth"
                      className="app-ping-auth-switch align-middle"
                      checked={useAuth}
                      onCheckedChange={onAuthChange}
                    />
                  </span>
                </div>
                <ModeExpand open={useAuth}>
                  <div className="app-ping-auth-grid grid grid-cols-1 gap-3 pt-4 sm:grid-cols-2">
                    <div className="flex flex-col gap-2">
                      <Label htmlFor="ping-username">{t.pingUsername}</Label>
                      <Input
                        id="ping-username"
                        name="databaseUsername"
                        value={username}
                        onChange={(event) => setUsername(event.target.value)}
                        autoComplete="off"
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <Label htmlFor="ping-password">{t.pingPassword}</Label>
                      <Input
                        id="ping-password"
                        name="databasePassword"
                        type="password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        // MDN: off is ignored on password fields; new-password is for
                        // credentials that are not this origin's login.
                        autoComplete="new-password"
                      />
                    </div>
                    <div className="flex flex-col gap-2 sm:col-span-2">
                      <Label htmlFor="ping-database">
                        {t.pingDatabaseOptional}
                      </Label>
                      <Input
                        id="ping-database"
                        name="database"
                        value={database}
                        onChange={(event) => setDatabase(event.target.value)}
                        placeholder="postgres / admin / master"
                        autoComplete="off"
                      />
                    </div>
                  </div>
                </ModeExpand>
              </div>
            </ModeExpand>
          </div>

          <div className="flex flex-col gap-3 border-t bg-muted/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-end">
            {loading && (
              <Button
                type="button"
                variant="outline"
                className="h-auto min-h-10 whitespace-normal [overflow-wrap:anywhere] pointer-coarse:min-h-11"
                onClick={cancel}
              >
                {t.cancelLookup}
              </Button>
            )}
            <Button
              type="submit"
              disabled={loading}
              className="h-auto min-h-10 w-full whitespace-normal [overflow-wrap:anywhere] pointer-coarse:min-h-11 sm:w-auto sm:min-w-36"
            >
              {loading ? (
                <>
                  <Loader2 className="lookup-spinner size-4 animate-spin" aria-hidden="true" />
                  {t.pingRunning}
                </>
              ) : (
                t.pingRunButton
              )}
            </Button>
          </div>
        </Card>
      </form>

      {!loading && !error && !result && (
        <EmptyState
          icon={Radar}
          title={t.pingEmptyTitle}
          description={t.pingEmptyDescription}
        />
      )}

      {loading && !result && (
        <div role="status" aria-busy="true">
          <span className="sr-only">{t.pingRunning}</span>
          <Skeleton className="h-40 rounded-lg" aria-hidden="true" />
        </div>
      )}

      {error && (
        <ErrorPanel
          message={error}
          // Re-submits the form as shown, so a retry checks exactly what the
          // visitor sees (including edits made since the failure).
          onRetry={
            isRetryableLookupError(thrownError?.value)
              ? () => formRef.current?.requestSubmit()
              : undefined
          }
          retryLabel={t.errorRetry}
        />
      )}

      {result && (
        <Card className="gap-0 overflow-hidden py-0">
          <div className="flex flex-wrap items-center gap-2 border-b bg-muted/30 px-4 py-3">
            {result.ok ? (
              <CircleCheck className="size-4 shrink-0 text-success" />
            ) : (
              <ServerCrash className="size-4 shrink-0 text-destructive" />
            )}
            <p className="text-sm font-semibold text-foreground">
              {result.ok ? t.pingStatusSuccess : t.pingStatusFailed}
            </p>
            <Badge
              variant={result.ok ? "success" : "destructive"}
              className="ms-auto font-mono tabular-nums"
            >
              <Timer className="size-3" aria-hidden="true" />
              {result.latencyMs} ms
            </Badge>
          </div>

          <div className="flex flex-col gap-4 p-4">
            <p
              key={`${result.messageKey ?? "legacy"}-${result.message}`}
              className="text-sm leading-relaxed text-foreground"
            >
              {formatPingMessage(result, t, ui)}
            </p>

            <dl className="app-ping-result-stats grid grid-cols-1 gap-3 border-y py-3 sm:grid-cols-3">
              <div>
                <dt className="text-[0.8125rem] font-medium text-muted-foreground">
                  {t.pingModeLabel}
                </dt>
                <dd className="mt-1 font-mono text-sm text-foreground uppercase">
                  {result.mode === "database"
                    ? t.pingModeDatabase
                    : result.mode}
                </dd>
              </div>
              <div>
                <dt className="text-[0.8125rem] font-medium text-muted-foreground">
                  {t.pingLatencyLabel}
                </dt>
                <dd className="mt-1 font-mono text-sm text-foreground tabular-nums">
                  {result.latencyMs} ms
                </dd>
              </div>
              <div>
                <dt className="text-[0.8125rem] font-medium text-muted-foreground">
                  {t.pingTargetLabel}
                </dt>
                <dd className="mt-1 font-mono text-sm break-all text-foreground">
                  {result.target}:{result.port}
                </dd>
              </div>
            </dl>

            {result.details && (
              <>
                <div className="app-result-actions flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-fit"
                    aria-expanded={showDetails}
                    aria-controls={showDetails ? "ping-details" : undefined}
                    onClick={() => setShowDetails((value) => !value)}
                  >
                    {showDetails ? t.pingHideDetails : t.pingShowDetails}
                  </Button>
                  <CopyButton
                    text={() => JSON.stringify(result.details, null, 2)}
                    copyKey={result.details}
                    label={t.copyRawOutput}
                    copiedLabel={core.copiedToClipboard}
                    failedLabel={core.copyFailed}
                    showLabel
                  />
                </div>
                {showDetails && (
                  <pre
              dir="ltr"
                    id="ping-details"
                    tabIndex={0}
                    className="max-h-96 overflow-auto overscroll-contain rounded-md border bg-muted p-4 font-mono text-xs text-foreground"
                  >
                    {JSON.stringify(result.details, null, 2)}
                  </pre>
                )}
              </>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}

function ModeExpand({
  open,
  children,
}: {
  open: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className="ping-mode-expand"
      data-open={open ? "true" : undefined}
      inert={open ? undefined : true}
      aria-hidden={!open}
    >
      <div className="ping-mode-expand-inner">{children}</div>
    </div>
  );
}

function PingModeTabs({
  mode,
  labels,
  helpers,
  onModeChange,
}: {
  mode: PingMode;
  labels: Record<PingMode, string>;
  helpers: Record<PingMode, string>;
  onModeChange: (mode: PingMode) => void;
}) {
  const { containerRef, view, canAnimate, radius } = useSegmentHighlight(mode);

  return (
    <Tabs
      value={mode}
      onValueChange={(value) => onModeChange(value as PingMode)}
      className="gap-2.5"
    >
      <div ref={containerRef} className="@container/modes relative isolate">
        <span
          className="tool-segment-highlight"
          style={{
            transform: `translate3d(${view.box.x}px, ${view.box.y}px, 0)`,
            width: view.box.width,
            height: view.box.height,
            opacity: view.visible ? 1 : 0,
            borderRadius: radius || undefined,
          }}
          data-animate={canAnimate ? "true" : undefined}
          data-slide={view.slide ? "true" : undefined}
          aria-hidden
        />
        <TabsList
          aria-labelledby="ping-mode-label"
          aria-describedby={`ping-mode-helper-${mode}`}
          className="app-ping-modes grid h-auto w-full grid-cols-1 @min-[10rem]/modes:grid-cols-2 @min-[18rem]/modes:grid-cols-4"
        >
          {PING_MODES.map((value) => (
            <TabsTrigger
              key={value}
              value={value}
              className={cn(
                "relative z-10 h-auto min-h-8 px-1 py-1.5 text-xs whitespace-normal [overflow-wrap:anywhere] transition-colors sm:text-[0.8125rem]",
                view.visible &&
                  "data-[state=active]:bg-transparent data-[state=active]:shadow-none dark:data-[state=active]:border-transparent dark:data-[state=active]:bg-transparent",
              )}
            >
              {labels[value]}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      <div className="grid min-h-8">
        {PING_MODES.map((value) => (
          <TabsContent
            key={value}
            value={value}
            forceMount
            inert={mode !== value}
            className={cn(
              "col-start-1 row-start-1 rounded-sm focus-visible:ring-2 focus-visible:ring-ring text-xs text-muted-foreground motion-safe:transition-opacity",
              mode === value
                ? "z-10 opacity-100"
                : "pointer-events-none z-0 opacity-0 select-none",
            )}
          >
            <p id={`ping-mode-helper-${value}`}>{helpers[value]}</p>
          </TabsContent>
        ))}
      </div>
    </Tabs>
  );
}
