"use client";

import Link, { useLinkStatus } from "next/link";
import { useI18n } from "@/components/i18n-provider";
import { cn } from "@/lib/utils";
import {
  getGroupTitle,
  getNavLabel,
  navGroups,
  type NavItem,
  type ToolKey,
} from "./nav-config";
import { AndroidMenu, useAndroidMenu } from "./android-menu";
import { useNavHighlight } from "./use-nav-highlight";

interface NavLinksProps {
  active?: ToolKey;
  onNavigate?: () => void;
}

/** The grouped navigation list shared by the desktop sidebar and mobile sheet. */
export function NavLinks({ active, onNavigate }: NavLinksProps) {
  const i18n = useI18n();
  const appMenu = useAndroidMenu();
  const toolsLabel = i18n.tool.navToolsLabel;

  return (
    <nav
      className={cn("flex flex-col", appMenu ? "gap-3 [&_p]:pb-1" : "gap-6")}
      aria-label={toolsLabel}
    >
      {navGroups.map((group) => (
        <div key={group.id} className="flex flex-col gap-0.5">
          <p className="px-3 pb-2 text-xs font-medium text-muted-foreground">
            {getGroupTitle(group.id, i18n)}
          </p>
          <NavGroupList
            items={group.items}
            active={active}
            onNavigate={onNavigate}
          />
        </div>
      ))}
      <AndroidMenu onNavigate={onNavigate} />
    </nav>
  );
}

interface NavGroupListProps {
  items: NavItem[];
  active?: ToolKey;
  onNavigate?: () => void;
}

function NavGroupList({
  items,
  active,
  onNavigate,
}: NavGroupListProps) {
  const i18n = useI18n();
  const { listRef, setItemRef, view, canAnimate } = useNavHighlight(active);

  return (
    <div ref={listRef} className="relative isolate flex flex-col gap-0.5">
      <span
        className="tool-nav-highlight absolute inset-x-0 top-0 z-0"
        style={{
          transform: `translate3d(0, ${view.box.y}px, 0)`,
          height: view.box.height,
          opacity: view.visible ? 1 : 0,
        }}
        data-animate={canAnimate ? "true" : undefined}
        data-slide={view.slide ? "true" : undefined}
        aria-hidden
      />
      {items.map((item) => {
        const isActive = active === item.key;

        return (
          <Link
            key={item.key}
            href={item.href}
            prefetch={false}
            ref={(node) => setItemRef(item.key, node)}
            onNavigate={onNavigate}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "group relative z-10 flex min-h-10 items-center gap-2.5 rounded-md px-3 py-1.5 text-sm font-medium lg:min-h-9 pointer-coarse:min-h-11 outline-none active:bg-sidebar-accent transition-colors duration-(--motion-fast) ease-[var(--ease-smooth)] focus-visible:ring-2 focus-visible:ring-ring/60",
              isActive
                ? "font-semibold text-foreground"
                : "text-muted-foreground hover:bg-sidebar-accent/45 hover:text-foreground",
              isActive && !view.visible && "tool-nav-item-fallback",
            )}
          >
            <NavIcon icon={item.icon} active={isActive} />
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {getNavLabel(item.key, i18n)}
            </span>
          </Link>
        );
      })}
    </div>
  );
}

/** Link owns pending state, including cancellation and superseding clicks. */
function NavIcon({ icon: Icon, active }: { icon: NavItem["icon"]; active: boolean }) {
  const { pending } = useLinkStatus();
  return (
    <span
      className={cn(
        "flex size-4 shrink-0 items-center justify-center",
        active || pending
          ? "text-foreground"
          : "text-muted-foreground group-hover:text-foreground",
      )}
    >
      <Icon className="size-4" strokeWidth={active ? 2 : 1.75} aria-hidden />
    </span>
  );
}
