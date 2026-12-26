import * as React from "react";

import { cn } from "@/lib/utils";

function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card"
      className={cn(
        "bg-card text-card-foreground flex flex-col min-w-0 gap-4 rounded-lg border py-4",
        className,
      )}
      {...props}
    />
  );
}

export { Card };
