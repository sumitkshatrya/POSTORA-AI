import { Activity } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import type { ActivityLogItem } from "@/types";

export function ActivityTimeline({
  items,
  timezone,
}: {
  items: ActivityLogItem[];
  timezone?: string;
}) {
  if (!items.length) {
    return (
      <div className="py-6 text-center text-xs text-muted-foreground">
        No recorded workspace activity yet.
      </div>
    );
  }

  return (
    <ol className="relative space-y-4 border-l border-border ml-2.5 pl-5">
      {items.map((item) => (
        <li key={item._id} className="relative">
          <span className="absolute -left-[27px] top-1 flex h-4 w-4 items-center justify-center rounded-full border border-border bg-surface">
            <Activity className="h-2.5 w-2.5 text-accent" />
          </span>
          <p className="text-sm font-medium text-foreground leading-snug">
            {item.description}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
            {formatDateTime(item.createdAt, timezone)}
          </p>
        </li>
      ))}
    </ol>
  );
}
