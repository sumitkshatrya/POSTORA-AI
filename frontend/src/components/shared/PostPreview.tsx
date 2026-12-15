import { CalendarClock } from "lucide-react";
import { PlatformBadge } from "./PlatformBadge";
import { StatusBadge } from "./StatusBadge";
import { formatDateTime } from "@/lib/utils";
import type { Post } from "@/types";

export function PostPreview({
  post,
  onClick,
}: {
  post: Post;
  onClick?: () => void;
}) {
  return (
    <div
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={(e) => {
        if (onClick && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onClick();
        }
      }}
      className="group flex flex-col justify-between rounded-lg border border-border bg-surface p-4 shadow-editorial transition-all hover:border-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer"
    >
      <div>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <PlatformBadge platform={post.platform} />
          <StatusBadge status={post.status} />
        </div>
        <h3 className="mt-3 text-sm font-bold text-foreground line-clamp-1 group-hover:text-accent transition-colors">
          {post.title}
        </h3>
        {post.headline && (
          <p className="mt-1 text-xs font-medium text-foreground/80 line-clamp-1">
            {post.headline}
          </p>
        )}
        <p className="mt-2 text-xs text-muted-foreground line-clamp-3 leading-relaxed whitespace-pre-line">
          {post.caption}
        </p>
      </div>

      <div className="mt-4 pt-3 border-t border-border flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span className="tabular-nums">v{post.currentVersion}</span>
        {post.scheduledAt ? (
          <span className="inline-flex items-center gap-1 tabular-nums">
            <CalendarClock className="h-3 w-3 text-accent" />
            {formatDateTime(post.scheduledAt, post.timezone)}
          </span>
        ) : (
          <span className="tabular-nums">{formatDateTime(post.updatedAt)}</span>
        )}
      </div>
    </div>
  );
}
