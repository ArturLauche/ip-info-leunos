import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  children?: ReactNode;
  className?: string;
}

/** A quiet network diagram pairs the current tool with its input hint. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  children,
  className,
}: EmptyStateProps) {
  return (
    <Card
      className={cn(
        "app-empty-state flex-row items-center justify-between gap-6 overflow-hidden border-dashed p-5 sm:px-7 sm:py-8",
        className,
      )}
    >
      <div className="min-w-0 max-w-xl">
        <h2 className="text-base font-semibold tracking-tight">{title}</h2>
        {description && (
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{description}</p>
        )}
        {children && <div className="mt-4">{children}</div>}
      </div>
      <div className="relative hidden w-56 shrink-0 items-center justify-center md:flex" aria-hidden>
        <svg viewBox="0 0 224 112" fill="none" className="w-full stroke-input">
          <path d="M12 56h200M40 16h16c24 0 16 40 44 40h24c28 0 20 40 44 40h16M40 96h16c24 0 16-40 44-40h24c28 0 20-40 44-40h16" />
          {[12, 40, 184, 212].map((x) =>
            (x === 12 || x === 212 ? [56] : [16, 96]).map((y) => (
              <circle key={x + "-" + y} cx={x} cy={y} r="3.5" className="fill-muted stroke-muted-foreground" />
            )),
          )}
        </svg>
        <span className="absolute grid size-11 place-items-center rounded-lg border border-input bg-card">
          <Icon className="size-5" />
        </span>
      </div>
    </Card>
  );
}
