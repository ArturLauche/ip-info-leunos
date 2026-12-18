/**
 * Framework-free state machine behind `useToolLookup`. Keeping the async
 * lifecycle here lets the cancellation, stale-response and retry rules be
 * unit-tested without a DOM environment. The hook only binds it to React
 * state and the navigation effects below.
 */

export interface LookupErrorState {
  /** Raw thrown value, mapped to a translated message during render. */
  value: unknown;
  /** The query that failed, when it came from a lookup (enables retry). */
  query?: string;
}

export interface LookupState<T> {
  loading: boolean;
  error: LookupErrorState | null;
  result: T | null;
}

export interface LookupUrlOptions {
  /** Builds the browser URL for a submitted query, or null to skip. */
  buildHref?: (query: string) => string | null;
  /** True when `href` moves to another route whose checker owns the lookup. */
  isCrossPath?: (href: string) => boolean;
  /** Reflects `href` in the browser URL (router.replace). */
  navigate?: (href: string) => void;
  /** Records a locally submitted query so its URL echo is not treated as navigation. */
  markSubmitted?: (query: string) => void;
}

export interface LookupControllerOptions<T> extends LookupUrlOptions {
  execute: (query: string, signal: AbortSignal) => Promise<T>;
  onChange: (state: LookupState<T>) => void;
  onStart?: () => void;
  initialLoading?: boolean;
}

export class LookupController<T> {
  private state: LookupState<T>;
  private sequence = 0;
  private abortController: AbortController | null = null;
  private currentQuery: string | null = null;
  private readonly options: LookupControllerOptions<T>;

  constructor(options: LookupControllerOptions<T>) {
    this.options = options;
    this.state = {
      loading: options.initialLoading ?? false,
      error: null,
      result: null,
    };
  }

  get snapshot(): LookupState<T> {
    return this.state;
  }

  /** The query whose result/error/loading state is on screen. */
  get activeQuery(): string | null {
    return this.currentQuery;
  }

  async run(query: string, { syncUrl = true }: { syncUrl?: boolean } = {}): Promise<void> {
    const trimmed = query.trim();
    if (!trimmed) return;

    const { buildHref, isCrossPath, navigate, markSubmitted, onStart, execute } = this.options;
    const href = syncUrl ? (buildHref?.(trimmed) ?? null) : null;
    if (href && isCrossPath?.(href)) {
      // A pathname change mounts a new checker (notably /asn → /asn/AS…).
      // Let that destination own the request instead of starting one here
      // that will immediately be aborted and repeated after navigation.
      navigate?.(href);
      return;
    }

    // Supersede the previous lookup: abort its fetch (saves egress) and
    // bump the sequence guard so a late response can never overwrite this one.
    this.abortCurrent();
    const controller = new AbortController();
    this.abortController = controller;
    this.currentQuery = trimmed;
    const seq = ++this.sequence;
    this.update({ loading: true, error: null, result: null });
    onStart?.();

    if (href) {
      markSubmitted?.(trimmed);
      navigate?.(href);
    }

    try {
      const data = await execute(trimmed, controller.signal);
      if (seq !== this.sequence || controller.signal.aborted) return;
      this.update({ loading: false, error: null, result: data });
    } catch (error) {
      // An abort is always superseded by a newer run, cancel, or unmount:
      // never surface it as an error state.
      if (seq !== this.sequence || controller.signal.aborted) return;
      this.update({ loading: false, error: { value: error, query: trimmed }, result: null });
    }
  }

  /** Clears the view and aborts any in-flight lookup. */
  cancel(): void {
    this.sequence += 1;
    this.abortCurrent();
    this.currentQuery = null;
    this.update({ loading: false, error: null, result: null });
  }

  /**
   * Surfaces a raw error (e.g. client-side validation) without running a
   * lookup. The value is mapped during render, so it follows locale switches.
   */
  showError(value: unknown): void {
    this.sequence += 1;
    this.abortCurrent();
    this.currentQuery = null;
    this.update({ loading: false, error: { value }, result: null });
  }

  /** Stops in-flight work and late updates, e.g. when the checker unmounts. */
  invalidate(): void {
    this.sequence += 1;
    this.abortCurrent();
  }

  private abortCurrent(): void {
    const controller = this.abortController;
    this.abortController = null;
    controller?.abort();
  }

  private update(next: LookupState<T>): void {
    this.state = next;
    this.options.onChange(next);
  }
}

/** The query a failed lookup may retry in place, or null when it cannot. */
export function retryQueryFor<T>(
  state: LookupState<T>,
  canRetry: (error: unknown) => boolean,
): string | null {
  const { error } = state;
  return error?.query && canRetry(error.value) ? error.query : null;
}

export interface LookupEffectInput {
  /** Current URL-synchronized query (`querySync.query`). */
  query: string;
  /** Identity of the `querySync` state object; changes only on external navigation. */
  syncToken: unknown;
  refreshKey: string | undefined;
  activeQuery: string | null;
}

export interface LookupEffectMemory {
  syncToken: unknown;
  refreshKey: string | undefined;
}

export type LookupEffectAction =
  | { type: "start"; query: string }
  | { type: "refresh"; query: string }
  | { type: "clear" }
  | { type: "none" };

/**
 * Decides what the mount/navigation effect must do for the current commit.
 * A query change (including one combined with a locale switch) starts exactly
 * one lookup; a locale switch alone refreshes the query on screen.
 */
export function planLookupEffect(
  memory: LookupEffectMemory | null,
  input: LookupEffectInput,
): LookupEffectAction {
  if (memory === null) {
    return input.query ? { type: "start", query: input.query } : { type: "none" };
  }
  if (memory.syncToken !== input.syncToken) {
    return input.query ? { type: "start", query: input.query } : { type: "clear" };
  }
  if (memory.refreshKey !== input.refreshKey && input.activeQuery) {
    return { type: "refresh", query: input.activeQuery };
  }
  return { type: "none" };
}
