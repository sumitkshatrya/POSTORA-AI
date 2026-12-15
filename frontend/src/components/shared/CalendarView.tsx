import { useState } from "react";
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
} from "date-fns";
import { ChevronLeft, ChevronRight, GripVertical } from "lucide-react";
import { PlatformBadge } from "./PlatformBadge";
import { StatusBadge } from "./StatusBadge";
import { Button } from "@/components/ui/button";
import {
  cn,
  formatDateTime,
  getZonedDayKey,
  getZonedTimeLabel,
  rescheduleToZonedDay,
  zonedInputToUtcDate,
} from "@/lib/utils";
import type { Post } from "@/types";

export type CalendarMode = "month" | "week" | "day" | "agenda";

interface CalendarViewProps {
  posts: Post[];
  mode: CalendarMode;
  onModeChange: (mode: CalendarMode) => void;
  currentDate: Date;
  onDateChange: (date: Date) => void;
  timezone: string;
  onSelectPost: (post: Post) => void;
  onReschedulePost: (post: Post, targetDate: Date) => void;
  externalDraggedPostId?: string | null;
  onClearExternalDrag?: () => void;
}

export function CalendarView({
  posts,
  mode,
  onModeChange,
  currentDate,
  onDateChange,
  timezone,
  onSelectPost,
  onReschedulePost,
  externalDraggedPostId,
  onClearExternalDrag,
}: CalendarViewProps) {
  const [draggedPostId, setDraggedPostId] = useState<string | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);

  const scheduledPosts = posts.filter((p) => Boolean(p.scheduledAt));
  const todayKey = getZonedDayKey(new Date(), timezone);
  const currentDayKey = getZonedDayKey(currentDate, timezone);

  const navigateStep = (dir: -1 | 1) => {
    if (mode === "month") {
      onDateChange(dir === 1 ? addMonths(currentDate, 1) : subMonths(currentDate, 1));
    } else if (mode === "week") {
      onDateChange(dir === 1 ? addDays(currentDate, 7) : subDays(currentDate, 7));
    } else {
      onDateChange(dir === 1 ? addDays(currentDate, 1) : subDays(currentDate, 1));
    }
  };

  const handleDropOnDay = (dayKey: string) => {
    setDragOverKey(null);
    const activeId = draggedPostId || externalDraggedPostId;
    setDraggedPostId(null);
    onClearExternalDrag?.();
    if (!activeId) return;

    const post = posts.find((p) => p._id === activeId);
    if (!post) return;

    const baseDate = post.scheduledAt ? new Date(post.scheduledAt) : new Date(Date.now() + 3600_000);
    const nextDate = rescheduleToZonedDay(baseDate, dayKey, timezone);
    onReschedulePost(post, nextDate);
  };

  const renderPostChip = (post: Post) => {
    const canDrag = post.status === "scheduled" || post.status === "approved";
    return (
      <div
        key={post._id}
        draggable={canDrag}
        onDragStart={() => setDraggedPostId(post._id)}
        onClick={() => onSelectPost(post)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelectPost(post);
          }
        }}
        className={cn(
          "group rounded border border-border bg-surface px-2 py-1.5 text-left text-[11px] shadow-sm transition-all hover:border-accent cursor-pointer",
          canDrag && "active:opacity-70"
        )}
      >
        <div className="flex items-center justify-between gap-1">
          <span className="font-bold uppercase tracking-wider text-[9px] text-accent">
            {post.platform}
          </span>
          {canDrag && (
            <GripVertical className="h-3 w-3 text-muted-foreground opacity-60 group-hover:opacity-100" />
          )}
        </div>
        <p className="font-semibold text-foreground truncate mt-0.5">{post.title}</p>
        <p className="text-[10px] text-muted-foreground tabular-nums">
          {post.scheduledAt ? getZonedTimeLabel(post.scheduledAt, timezone) : ""}
        </p>
      </div>
    );
  };

  const monthDays = (() => {
    const start = startOfWeek(startOfMonth(currentDate));
    const end = endOfWeek(endOfMonth(currentDate));
    const days: Date[] = [];
    let cursor = start;
    while (cursor <= end) {
      days.push(cursor);
      cursor = addDays(cursor, 1);
    }
    return days;
  })();

  const weekDays = (() => {
    const start = startOfWeek(currentDate);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  })();

  return (
    <div className="rounded-lg border border-border bg-surface shadow-editorial overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-3 sm:px-4 py-3 bg-muted/40">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
          <Button
            size="icon"
            variant="outline"
            aria-label="Previous period"
            onClick={() => navigateStep(-1)}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onDateChange(zonedInputToUtcDate(`${todayKey}T12:00`, timezone))}
          >
            Today
          </Button>
          <Button
            size="icon"
            variant="outline"
            aria-label="Next period"
            onClick={() => navigateStep(1)}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <h2 className="ml-1 sm:ml-2 text-sm sm:text-base font-bold text-foreground truncate">
            {mode === "day"
              ? new Intl.DateTimeFormat("en-US", {
                  timeZone: timezone,
                  weekday: "long",
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                }).format(currentDate)
              : format(currentDate, "MMMM yyyy")}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-md border border-border bg-surface p-1 w-full sm:w-auto justify-between sm:justify-start">
          {(["month", "week", "day", "agenda"] as CalendarMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onModeChange(m)}
              className={cn(
                "flex-1 sm:flex-initial rounded-sm px-2.5 py-1 text-xs font-semibold capitalize transition-colors",
                mode === m
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* Month View */}
      {mode === "month" && (
        <div className="overflow-x-auto">
          <div className="min-w-[700px]">
            <div className="grid grid-cols-7 border-b border-border bg-muted/30">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div
                  key={d}
                  className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground"
                >
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {monthDays.map((day) => {
                const key = format(day, "yyyy-MM-dd");
                const dayPosts = scheduledPosts.filter(
                  (p) => p.scheduledAt && getZonedDayKey(p.scheduledAt, timezone) === key
                );
                const isToday = key === todayKey;
                const inMonth = isSameMonth(day, currentDate);
                return (
                  <div
                    key={key}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverKey(key);
                    }}
                    onDragLeave={() => setDragOverKey(null)}
                    onDrop={() => handleDropOnDay(key)}
                    className={cn(
                      "min-h-[120px] border-b border-r border-border p-2 space-y-1.5 transition-colors",
                      !inMonth && "bg-muted/25 opacity-60",
                      dragOverKey === key && "bg-accent-soft/60"
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={cn(
                          "inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                          isToday ? "bg-accent text-white" : "text-foreground"
                        )}
                      >
                        {format(day, "d")}
                      </span>
                    </div>
                    <div className="space-y-1">{dayPosts.map(renderPostChip)}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Week View */}
      {mode === "week" && (
        <div className="grid grid-cols-1 md:grid-cols-7 divide-y md:divide-y-0 md:divide-x divide-border">
          {weekDays.map((day) => {
            const key = format(day, "yyyy-MM-dd");
            const dayPosts = scheduledPosts.filter(
              (p) => p.scheduledAt && getZonedDayKey(p.scheduledAt, timezone) === key
            );
            return (
              <div
                key={key}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverKey(key);
                }}
                onDragLeave={() => setDragOverKey(null)}
                onDrop={() => handleDropOnDay(key)}
                className={cn(
                  "min-h-[96px] md:min-h-[260px] p-3 space-y-2 transition-colors",
                  dragOverKey === key && "bg-accent-soft/60"
                )}
              >
                <div className="border-b border-border pb-2">
                  <p className="text-[11px] font-bold uppercase text-muted-foreground">
                    {format(day, "EEE")}
                  </p>
                  <p className="text-base font-bold text-foreground tabular-nums">
                    {format(day, "MMM d")}
                  </p>
                </div>
                <div className="space-y-2">{dayPosts.map(renderPostChip)}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* Day View */}
      {mode === "day" && (
        <div className="p-5 space-y-3">
          {(() => {
            const dayPosts = scheduledPosts.filter(
              (p) => p.scheduledAt && getZonedDayKey(p.scheduledAt, timezone) === currentDayKey
            );
            if (!dayPosts.length) {
              return (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  No posts scheduled for{" "}
                  {new Intl.DateTimeFormat("en-US", {
                    timeZone: timezone,
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                  }).format(currentDate)}{" "}
                  ({timezone}).
                </p>
              );
            }
            return dayPosts.map((post) => (
              <div
                key={post._id}
                onClick={() => onSelectPost(post)}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-md border border-border p-4 hover:border-accent cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <PlatformBadge platform={post.platform} />
                    <StatusBadge status={post.status} />
                  </div>
                  <p className="mt-2 text-sm font-bold text-foreground truncate">{post.title}</p>
                  <p className="text-xs text-muted-foreground line-clamp-1">{post.caption}</p>
                </div>
                <div className="text-xs font-semibold tabular-nums text-foreground shrink-0">
                  {formatDateTime(post.scheduledAt, timezone)}
                </div>
              </div>
            ));
          })()}
        </div>
      )}

      {/* Agenda View */}
      {mode === "agenda" && (
        <div className="divide-y divide-border">
          {scheduledPosts.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No scheduled or published timeline posts yet.
            </p>
          ) : (
            [...scheduledPosts]
              .sort(
                (a, b) =>
                  new Date(a.scheduledAt || 0).getTime() -
                  new Date(b.scheduledAt || 0).getTime()
              )
              .map((post) => (
                <div
                  key={post._id}
                  onClick={() => onSelectPost(post)}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 hover:bg-muted/40 cursor-pointer"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <PlatformBadge platform={post.platform} />
                      <StatusBadge status={post.status} />
                    </div>
                    <p className="text-sm font-bold text-foreground truncate">{post.title}</p>
                  </div>
                  <div className="text-xs font-medium text-muted-foreground tabular-nums shrink-0">
                    {formatDateTime(post.scheduledAt, timezone)} ({timezone})
                  </div>
                </div>
              ))
          )}
        </div>
      )}
    </div>
  );
}
