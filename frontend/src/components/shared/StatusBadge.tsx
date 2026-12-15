import { cn } from "@/lib/utils";
import type { PostStatus } from "@/types";

const STATUS_STYLES: Record<
  PostStatus | "cancelled",
  { label: string; className: string; dotClass: string }
> = {
  draft: {
    label: "Draft",
    className: "bg-muted text-foreground border-border",
    dotClass: "bg-muted-foreground",
  },
  pending_approval: {
    label: "Pending Approval",
    className: "bg-amber-brand/15 text-[#9c6f0d] dark:text-[#f4b942] border-amber-brand/30",
    dotClass: "bg-amber-brand",
  },
  approved: {
    label: "Approved",
    className: "bg-success-soft text-success border-success/30",
    dotClass: "bg-success",
  },
  rejected: {
    label: "Rejected",
    className: "bg-danger-soft text-danger border-danger/30",
    dotClass: "bg-danger",
  },
  scheduled: {
    label: "Scheduled",
    className: "bg-accent-soft text-accent border-accent/30",
    dotClass: "bg-accent",
  },
  queued: {
    label: "Queued",
    className: "bg-accent-soft text-accent border-accent/30",
    dotClass: "bg-accent animate-pulse",
  },
  processing: {
    label: "Processing",
    className: "bg-amber-brand/15 text-[#9c6f0d] dark:text-[#f4b942] border-amber-brand/30",
    dotClass: "bg-amber-brand animate-pulse",
  },
  published: {
    label: "Published",
    className: "bg-success-soft text-success border-success/30",
    dotClass: "bg-success",
  },
  failed: {
    label: "Failed",
    className: "bg-danger-soft text-danger border-danger/30",
    dotClass: "bg-danger",
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-muted text-muted-foreground border-border",
    dotClass: "bg-muted-foreground",
  },
};

export function StatusBadge({
  status,
  className,
}: {
  status: PostStatus | "cancelled";
  className?: string;
}) {
  const cfg = STATUS_STYLES[status] || STATUS_STYLES.draft;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-[11px] font-semibold tracking-wide",
        cfg.className,
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", cfg.dotClass)} />
      {cfg.label}
    </span>
  );
}
