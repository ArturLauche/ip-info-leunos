"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { ArrowDownToLine, Info, RefreshCw, Settings, Wifi } from "lucide-react";

const actions = [
  ["update", ArrowDownToLine],
  ["diagnostics", Wifi],
  ["reload", RefreshCw],
  ["settings", Settings],
  ["about", Info],
] as const;

type AndroidLabels = {
  diagnostics: string;
  reload: string;
  settings: string;
  about: string;
  update?: string;
};

const AppMenu = createContext<AndroidLabels | null>(null);

/** Android supplies display text only. Destinations are fixed here, never supplied by a message. */
export function readAndroidMenu(
  event: Pick<MessageEvent, "isTrusted" | "source" | "ports" | "data">,
): AndroidLabels | null {
  if (
    !event.isTrusted || event.source !== null || event.ports.length > 0 ||
    typeof event.data !== "string" || event.data.length > 1024
  ) return null;

  try {
    const data = JSON.parse(event.data);
    if (data?.type !== "ipinfo-menu-v1") return null;
    for (const [action] of actions) {
      const label = data[action];
      if (action === "update" && label === undefined) continue;
      if (typeof label !== "string" || !label.trim() || label.length > 100) return null;
    }
    return data;
  } catch {
    return null;
  }
}

/** One listener for both navigation layouts, including when the mobile drawer isn't mounted. */
export function AndroidMenuProvider({ children }: { children: ReactNode }) {
  const [labels, setLabels] = useState<AndroidLabels | null>(null);
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      const menu = readAndroidMenu(event);
      if (menu) setLabels(menu);
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, []);

  return <AppMenu value={labels}>{children}</AppMenu>;
}

export function useAndroidMenu() {
  return useContext(AppMenu);
}

export function AndroidMenu({ onNavigate }: { onNavigate?: () => void }) {
  const labels = useAndroidMenu();
  return labels ? <AndroidMenuLinks labels={labels} onNavigate={onNavigate} /> : null;
}

export function AndroidMenuLinks({
  labels,
  onNavigate,
}: {
  labels: AndroidLabels;
  onNavigate?: () => void;
}) {
  return (
    <div data-ipinfo-menu="v1" role="group" aria-label="Android" className="flex flex-col gap-0.5">
      <p className="px-3 pb-2 text-xs font-medium text-muted-foreground" aria-hidden>
        Android
      </p>
      {actions.map(([action, Icon]) => labels[action] && (
        <a
          key={action}
          href={`ipinfo-app://menu/v1/${action}`}
          onClick={onNavigate}
          className="flex min-h-12 items-center gap-2.5 rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground outline-none transition-colors hover:bg-sidebar-accent/45 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 active:bg-sidebar-accent"
        >
          <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
          <span className="min-w-0 [overflow-wrap:anywhere]">{labels[action]}</span>
        </a>
      ))}
    </div>
  );
}
