import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ChevronLeft, ChevronRight, Eye, History, RefreshCw } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { PlatformBadge } from "@/components/shared/PlatformBadge";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { formatDateTime } from "@/lib/utils";
import type { PublishingJob } from "@/types";

export function PublishingHistoryPage() {
  const { activeBusiness, user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState("all");
  const [platformFilter, setPlatformFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [selectedJob, setSelectedJob] = useState<PublishingJob | null>(null);

  const historyQuery = useQuery({
    queryKey: ["publishing", "history", activeBusiness?._id, statusFilter, platformFilter, page],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (activeBusiness) qs.set("businessId", activeBusiness._id);
      if (statusFilter !== "all") qs.set("status", statusFilter);
      if (platformFilter !== "all") qs.set("platform", platformFilter);
      qs.set("page", String(page));
      qs.set("limit", "20");
      return apiRequest<{
        jobs: PublishingJob[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
      }>(`/publishing/history?${qs.toString()}`);
    },
    enabled: Boolean(activeBusiness),
    refetchInterval: (query) => {
      const list = query.state.data?.jobs || [];
      return list.some((j) => j.status === "queued" || j.status === "processing") ? 5000 : false;
    },
  });

  const retryMutation = useMutation({
    mutationFn: (jobId: string) =>
      apiRequest(`/publishing/jobs/${jobId}/retry`, { method: "POST" }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["publishing"] });
      await queryClient.invalidateQueries({ queryKey: ["posts"] });
      await queryClient.invalidateQueries({ queryKey: ["analytics"] });
      toast({
        title: "Job re-queued",
        description: "BullMQ worker will retry publishing.",
        variant: "success",
      });
    },
    onError: (err) => {
      toast({
        title: "Retry failed",
        description: err instanceof Error ? err.message : "Could not retry job",
        variant: "error",
      });
    },
  });

  if (!activeBusiness) {
    return (
      <EmptyState
        icon={History}
        title="Select or create a Brand Workspace first"
        description="Publishing History tracks job execution per Brand Workspace."
        actionLabel="Create Brand Workspace"
        onAction={() => navigate("/onboarding")}
      />
    );
  }

  const jobs = historyQuery.data?.jobs || [];
  const pagination = historyQuery.data?.pagination;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Execution & Audit"
        title="Publishing History"
        description="Inspect BullMQ job execution logs, provider responses (Live Meta vs Sandbox), and retry failed deliveries."
        actions={
          <Button variant="outline" onClick={() => void historyQuery.refetch()}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
        }
      />

      <div className="grid grid-cols-1 sm:flex sm:flex-wrap gap-3 rounded-lg border border-border bg-surface p-3.5 shadow-editorial">
        <Select
          value={statusFilter}
          onValueChange={(v) => {
            setStatusFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-full sm:w-[170px]">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Job Statuses</SelectItem>
            <SelectItem value="scheduled">Scheduled</SelectItem>
            <SelectItem value="queued">Queued</SelectItem>
            <SelectItem value="processing">Processing</SelectItem>
            <SelectItem value="published">Published</SelectItem>
            <SelectItem value="failed">Failed</SelectItem>
            <SelectItem value="cancelled">Cancelled</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={platformFilter}
          onValueChange={(v) => {
            setPlatformFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-full sm:w-[160px]">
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
      </div>

      {historyQuery.isLoading ? (
        <LoadingState label="Loading publishing jobs..." />
      ) : historyQuery.error ? (
        <ErrorState
          message={historyQuery.error instanceof Error ? historyQuery.error.message : "Failed to load"}
          onRetry={() => void historyQuery.refetch()}
        />
      ) : jobs.length === 0 ? (
        <EmptyState
          icon={History}
          title="No publishing jobs recorded yet"
          description="Schedule or publish an approved post to inspect provider responses and job event trails here."
        />
      ) : (
        <>
          {/* Mobile Card List */}
          <div className="space-y-3 md:hidden">
            {jobs.map((job) => {
              const postObj = typeof job.postId === "object" ? job.postId : null;
              return (
                <div
                  key={job._id}
                  className="rounded-lg border border-border bg-surface p-4 shadow-editorial space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <PlatformBadge platform={job.platform} />
                      <StatusBadge status={job.status} />
                    </div>
                    <span className="inline-flex rounded border border-border bg-muted px-2 py-0.5 text-[10px] font-mono shrink-0">
                      {job.providerMode === "live_meta" ? "Meta Graph" : "Mock Sandbox"}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-foreground truncate">
                      {postObj?.title || job.postTitleSnapshot || "Deleted Post"}
                    </p>
                    {job.errorMessage ? (
                      <p className="text-xs text-danger flex items-start gap-1 mt-1 break-words">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        <span>{job.errorMessage}</span>
                      </p>
                    ) : (
                      <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                        {postObj?.caption || job.idempotencyKey}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] text-muted-foreground border-t border-border pt-2.5 tabular-nums">
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider">Scheduled</span>
                      <span className="text-foreground font-medium">
                        {formatDateTime(job.scheduledFor, user?.timezone)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider">Completed</span>
                      <span className="text-foreground font-medium">
                        {formatDateTime(job.completedAt, user?.timezone)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSelectedJob(job)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Logs
                    </Button>
                    {job.status === "failed" && (
                      <Button
                        size="sm"
                        disabled={retryMutation.isPending}
                        onClick={() => retryMutation.mutate(job._id)}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Retry
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Tablet/Desktop Table */}
          <div className="hidden md:block rounded-lg border border-border bg-surface shadow-editorial overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    <th className="px-4 py-3">Post</th>
                    <th className="px-4 py-3">Platform</th>
                    <th className="px-4 py-3">Provider</th>
                    <th className="px-4 py-3">Scheduled For</th>
                    <th className="px-4 py-3">Completed</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-sm">
                  {jobs.map((job) => {
                    const postObj = typeof job.postId === "object" ? job.postId : null;
                    return (
                      <tr key={job._id} className="hover:bg-muted/25 transition-colors">
                        <td className="px-4 py-3.5 max-w-[260px]">
                          <p className="font-semibold text-foreground truncate">
                            {postObj?.title || job.postTitleSnapshot || "Deleted Post"}
                          </p>
                          {job.errorMessage ? (
                            <p className="text-xs text-danger flex items-center gap-1 mt-0.5 truncate">
                              <AlertCircle className="h-3 w-3 shrink-0" />
                              {job.errorMessage}
                            </p>
                          ) : (
                            <p className="text-xs text-muted-foreground truncate">
                              {postObj?.caption || job.idempotencyKey}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <PlatformBadge platform={job.platform} />
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="inline-flex rounded border border-border bg-muted px-2 py-0.5 text-[11px] font-mono">
                            {job.providerMode === "live_meta" ? "Meta Graph API" : "Mock Sandbox"}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-muted-foreground tabular-nums">
                          {formatDateTime(job.scheduledFor, user?.timezone)}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-muted-foreground tabular-nums">
                          {formatDateTime(job.completedAt, user?.timezone)}
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge status={job.status} />
                        </td>
                        <td className="px-4 py-3.5 text-right space-x-2 whitespace-nowrap">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedJob(job)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Logs
                          </Button>
                          {job.status === "failed" && (
                            <Button
                              size="sm"
                              disabled={retryMutation.isPending}
                              onClick={() => retryMutation.mutate(job._id)}
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              Retry
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-muted-foreground tabular-nums">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} jobs)
              </p>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Prev
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <Dialog open={Boolean(selectedJob)} onOpenChange={(o) => !o && setSelectedJob(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Publishing Job Diagnostics</DialogTitle>
            <DialogDescription className="break-all">
              Idempotency key:{" "}
              <code className="font-mono text-xs">{selectedJob?.idempotencyKey}</code>
            </DialogDescription>
          </DialogHeader>

          {selectedJob && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded border border-border p-2.5">
                  <p className="text-muted-foreground">Status</p>
                  <div className="mt-1">
                    <StatusBadge status={selectedJob.status} />
                  </div>
                </div>
                <div className="rounded border border-border p-2.5">
                  <p className="text-muted-foreground">Attempts</p>
                  <p className="mt-1 font-bold tabular-nums">
                    {selectedJob.attempts} / {selectedJob.maxAttempts}
                  </p>
                </div>
                <div className="rounded border border-border p-2.5">
                  <p className="text-muted-foreground">Mode</p>
                  <p className="mt-1 font-mono font-semibold">{selectedJob.providerMode}</p>
                </div>
                <div className="rounded border border-border p-2.5">
                  <p className="text-muted-foreground">BullMQ Job</p>
                  <p className="mt-1 font-mono truncate">{selectedJob.bullJobId || "—"}</p>
                </div>
              </div>

              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
                  Event Log
                </p>
                <ul className="space-y-2 rounded-md border border-border bg-muted/40 p-3 max-h-44 overflow-y-auto text-xs">
                  {selectedJob.eventLog.map((ev, i) => (
                    <li key={i} className="flex items-start justify-between gap-3">
                      <div>
                        <span className="font-mono font-semibold">{ev.event}</span>
                        {ev.detail && (
                          <p className="text-muted-foreground mt-0.5">{ev.detail}</p>
                        )}
                      </div>
                      <span className="text-[10px] text-muted-foreground tabular-nums shrink-0">
                        {formatDateTime(ev.timestamp, user?.timezone)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {selectedJob.providerResponse && (
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
                    Provider Response Payload
                  </p>
                  <pre className="rounded-md border border-border bg-muted/60 p-3 text-[11px] font-mono overflow-x-auto">
                    {JSON.stringify(selectedJob.providerResponse, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
