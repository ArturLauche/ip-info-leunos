"use client";

import * as React from "react";
import { Monitor, MoonStar, Sun } from "lucide-react";
import { useTheme } from "next-themes";

import { useShellOverlay } from "@/hooks/use-shell-overlay";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface ModeToggleProps {
  labels: {
    toggle: string;
    light: string;
    dark: string;
    system: string;
  };
  align?: "start" | "center" | "end";
}

export function ModeToggle({ labels, align = "end" }: ModeToggleProps) {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  const [open, setOpen] = useShellOverlay("navigation");

  React.useEffect(() => setMounted(true), []);

  const options = [
    { value: "light", label: labels.light, icon: Sun },
    { value: "dark", label: labels.dark, icon: MoonStar },
    { value: "system", label: labels.system, icon: Monitor },
  ] as const;

  return (
    <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={labels.toggle} type="button">
          <Sun className="size-4 opacity-100 transition-opacity dark:opacity-0" aria-hidden="true" />
          <MoonStar className="absolute size-4 opacity-0 transition-opacity dark:opacity-100" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} className="min-w-36">
        <DropdownMenuRadioGroup value={mounted ? theme : undefined} onValueChange={setTheme}>
          {options.map(({ value, label, icon: Icon }) => (
            <DropdownMenuRadioItem
              key={value}
              value={value}
              className="data-[state=checked]:bg-accent data-[state=checked]:text-accent-foreground"
            >
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
