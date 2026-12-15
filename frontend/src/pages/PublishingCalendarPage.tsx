import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { addMonths, endOfMonth, startOfMonth, subMonths } from "date-fns";
import { CalendarDays, CalendarPlus, Globe, GripVertical } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { CalendarView, type CalendarMode } from "@/components/shared/CalendarView";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { PlatformBadge } from "@/components/shared/PlatformBadge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import { COMMON_TIMEZONES, dateToZonedInput, zonedInputToUtcDate } from "@/lib/utils";
import type { Post } from "@/types";

export function PublishingCalendarPage() {
  const { activeBusiness, user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [mode, setMode] = useState<CalendarMode>(() =>
    typeof window !== "undefined" && window.innerWidth < 768 ? "agenda" : "month"
  );
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [platformFilter, setPlatformFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [timezone, setTimezone] = useState(user?.timezone || "UTC");
  const [timezoneOverridden, setTimezoneOverridden] = useState(false);

  useEffect(() => {
    if (!timezoneOverridden && user?.timezone) {
      setTimezone(user.timezone);
    }
  }, [user?.timezone, timezoneOverridden]);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [selectedPostId, setSelectedPostId] = useState("");
  const [scheduledDateTime, setScheduledDateTime] = useState("");
  const [draggedApprovedId, setDraggedApprovedId] = useState<string | null>(null);

  const dateWindow = useMemo(() => {
    const from = startOfMonth(subMonths(currentDate, 1)).toISOString();
    const to = endOfMonth(addMonths(currentDate, 1)).toISOString();
    return { from, to };
  }, [currentDate]);

  const calendarPostsQuery = useQuery({
    queryKey: [
      "posts",
      "calendar",
      activeBusiness?._id,
      platformFilter,
      statusFilter,
      dateWindow.from,
      dateWindow.to,
    ],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (activeBusiness) qs.set("businessId", activeBusiness._id);
      if (platformFilter !== "all") qs.set("platform", platformFilter);
      if (statusFilter !== "all") qs.set("status", statusFilter);
      qs.set("from", dateWindow.from);
      qs.set("to", dateWindow.to);
      qs.set("limit", "100");
      return apiRequest<{ posts: Post[] }>(`/posts?${qs.toString()}`);
    },
    enabled: Boolean(activeBusiness),
  });

  const approvedUnscheduledQuery = useQuery({
    queryKey: ["posts", "approved-unscheduled", activeBusiness?._id, platformFilter],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (activeBusiness) qs.set("businessId", activeBusiness._id);
      if (platformFilter !== "all") qs.set("platform", platformFilter);
      qs.set("status", "approved");
      qs.set("limit", "50");
      return apiRequest<{ posts: Post[] }>(`/posts?${qs.toString()}`);
    },
    enabled: Boolean(activeBusiness),
  });

  const rescheduleMutation = useMutation({
    mutationFn: ({ postId, date }: { postId: string; date: Date }) =>
      apiRequest(`/posts/${postId}/schedule`, {
        method: "POST",
        body: JSON.stringify({
          scheduledAt: date.toISOString(),
          timezone,
        }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["posts"] });
      await queryClient.invalidateQueries({ queryKey: ["publishing"] });
      await queryClient.invalidateQueries({ queryKey: ["analytics"] });
      setScheduleOpen(false);
      toast({ title: "Schedule updated", variant: "success" });
    },
    onError: (err) => {
      toast({
        title: "Scheduling prevented",
        description: err instanceof Error ? err.message : "Could not schedule post",
        variant: "error",
      });
    },
  });

  if (!activeBusiness) {
    return (
      <EmptyState
        icon={CalendarDays}
        title="Select or create a Brand Workspace first"
        description="Publishing Calendar schedules posts per Brand Workspace."
        actionLabel="Create Brand Workspace"
        onAction={() => navigate("/onboarding")}
      />
    );
  }

  const calendarPosts = calendarPostsQuery.data?.posts || [];
  const approvedPosts = (approvedUnscheduledQuery.data?.posts || []).filter(
    (p) => p.status === "approved" && !p.scheduledAt
  );
  const scheduledCalendarPosts = calendarPosts.filter(
    (p) => p.status === "scheduled" && !approvedPosts.some((ap) => ap._id === p._id)
  );
  const eligibleToSchedule = [...approvedPosts, ...scheduledCalendarPosts];
  const combinedPosts = [
    ...calendarPosts,
    ...approvedPosts.filter((ap) => !calendarPosts.some((cp) => cp._id === ap._id)),
  ];

  const handleOpenScheduleModal = (preselectId?: string) => {
    const future = new Date(Date.now() + 2 * 60 * 60 * 1000);
    setScheduledDateTime(dateToZonedInput(future, timezone));
    setSelectedPostId(preselectId || eligibleToSchedule[0]?._id || "");
    setScheduleOpen(true);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Timezone-Aware Automation"
        title="Publishing Calendar"
        description="Drag and drop approved or scheduled posts onto any day. Past-time slots are automatically blocked."
        actions={
          <Button onClick={() => handleOpenScheduleModal()}>
            <CalendarPlus className="h-4 w-4" />
            Schedule Approved Post
          </Button>
        }
      />

      {/* Filters & Timezone Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 rounded-lg border border-border bg-surface p-3.5 shadow-editorial">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <Select value={platformFilter} onValueChange={setPlatformFilter}>
            <SelectTrigger className="w-full lg:w-[155px]">
              <SelectValue placeholder="Platform" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Platforms</SelectItem>
              <SelectItem value="instagram">Instagram</SelectItem>
              <SelectItem value="facebook">Facebook</SelectItem>
              <SelectItem value="linkedin">LinkedIn</SelectItem>
              <SelectItem value="x">X</SelectItem>
            </SelectContent>
          </Select>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full lg:w-[165px]">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="scheduled">Scheduled</SelectItem>
              <SelectItem value="queued">Queued</SelectItem>
              <SelectItem value="published">Published</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <Globe className="h-4 w-4 text-accent shrink-0" />
          <span className="text-xs font-semibold text-muted-foreground shrink-0">Timezone:</span>
          <Select
            value={timezone}
            onValueChange={(val) => {
              setTimezoneOverridden(true);
              setTimezone(val);
            }}
          >
            <SelectTrigger className="w-full sm:w-[200px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {COMMON_TIMEZONES.map((tz) => (
                <SelectItem key={tz} value={tz}>
                  {tz}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {approvedPosts.length > 0 && (
        <div className="rounded-lg border border-border bg-surface p-4 shadow-editorial space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Unscheduled Approved Queue ({approvedPosts.length}) — Drag onto a calendar day or click to schedule
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {approvedPosts.map((post) => (
              <div
                key={post._id}
                draggable
                onDragStart={() => setDraggedApprovedId(post._id)}
                onDragEnd={() => setDraggedApprovedId(null)}
                onClick={() => handleOpenScheduleModal(post._id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === "Enter" && handleOpenScheduleModal(post._id)}
                className="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-1.5 text-xs hover:border-accent cursor-grab active:cursor-grabbing"
              >
                <GripVertical className="h-3.5 w-3.5 text-muted-foreground" />
                <PlatformBadge platform={post.platform} />
                <span className="font-semibold text-foreground max-w-[180px] truncate">
                  {post.title}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {calendarPostsQuery.isLoading ? (
        <LoadingState label="Loading publishing calendar..." />
      ) : calendarPostsQuery.error ? (
        <ErrorState
          message={
            calendarPostsQuery.error instanceof Error
              ? calendarPostsQuery.error.message
              : "Failed to load"
          }
          onRetry={() => void calendarPostsQuery.refetch()}
        />
      ) : (
        <CalendarView
          posts={combinedPosts}
          mode={mode}
          onModeChange={setMode}
          currentDate={currentDate}
          onDateChange={setCurrentDate}
          timezone={timezone}
          externalDraggedPostId={draggedApprovedId}
          onClearExternalDrag={() => setDraggedApprovedId(null)}
          onSelectPost={(post) => navigate(`/library?postId=${post._id}`)}
          onReschedulePost={(post, nextDate) => {
            if (nextDate.getTime() < Date.now()) {
              toast({
                title: "Cannot schedule in the past",
                description: "Choose today or a future date slot.",
                variant: "error",
              });
              return;
            }
            rescheduleMutation.mutate({ postId: post._id, date: nextDate });
          }}
        />
      )}

      <Dialog open={scheduleOpen} onOpenChange={setScheduleOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Schedule Approved Post</DialogTitle>
            <DialogDescription>
              Wall-clock time below is interpreted in <strong>{timezone}</strong>.
            </DialogDescription>
          </DialogHeader>

          {eligibleToSchedule.length === 0 ? (
            <div className="space-y-4 py-2">
              <p className="text-sm text-muted-foreground">
                No approved posts are waiting for a calendar slot. Approve a draft first in
                Approval Center.
              </p>
              <Button onClick={() => navigate("/approvals")} className="w-full">
                Open Approval Center
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label>Select Approved Post</Label>
                <Select value={selectedPostId} onValueChange={setSelectedPostId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose post" />
                  </SelectTrigger>
                  <SelectContent>
                    {eligibleToSchedule.map((p) => (
                      <SelectItem key={p._id} value={p._id}>
                        [{p.platform.toUpperCase()}] {p.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cal-dt">Publish Date & Time ({timezone})</Label>
                <Input
                  id="cal-dt"
                  type="datetime-local"
                  value={scheduledDateTime}
                  onChange={(e) => setScheduledDateTime(e.target.value)}
                />
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="outline" onClick={() => setScheduleOpen(false)}>
                  Cancel
                </Button>
                <Button
                  disabled={
                    rescheduleMutation.isPending || !selectedPostId || !scheduledDateTime
                  }
                  onClick={() =>
                    rescheduleMutation.mutate({
                      postId: selectedPostId,
                      date: zonedInputToUtcDate(scheduledDateTime, timezone),
                    })
                  }
                >
                  {rescheduleMutation.isPending ? "Queueing..." : "Confirm Schedule"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
