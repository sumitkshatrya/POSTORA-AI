import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Copy,
  FolderKanban,
  Plus,
  Rocket,
  RotateCcw,
  Save,
  Search,
  Trash2,
} from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ApprovalPanel } from "@/components/shared/ApprovalPanel";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { ContentEditor, type EditablePostDraft } from "@/components/shared/ContentEditor";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { PlatformPreview } from "@/components/shared/PlatformPreview";
import { PostPreview } from "@/components/shared/PostPreview";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import { dateToZonedInput, formatDateTime, zonedInputToUtcDate } from "@/lib/utils";
import type { ApprovalHistoryItem, Post, PostVersion } from "@/types";

export function ContentLibraryPage() {
  const { activeBusiness, user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [platformFilter, setPlatformFilter] = useState("all");
  const [page, setPage] = useState(1);
  const urlPostId = searchParams.get("postId");
  const [selectedPostId, setSelectedPostId] = useState<string | null>(urlPostId);

  useEffect(() => {
    setSelectedPostId(urlPostId);
  }, [urlPostId]);
  const [deleteTarget, setDeleteTarget] = useState<Post | null>(null);
  const [pendingWarningConfirm, setPendingWarningConfirm] = useState<{
    comment?: string;
    flaggedCount: number;
  } | null>(null);
  const [scheduleInput, setScheduleInput] = useState("");
  const [draft, setDraft] = useState<EditablePostDraft | null>(null);

  const userTimezone = user?.timezone || "UTC";

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const postsQuery = useQuery({
    queryKey: [
      "posts",
      activeBusiness?._id,
      statusFilter,
      platformFilter,
      debouncedSearch,
      page,
    ],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (activeBusiness) qs.set("businessId", activeBusiness._id);
      if (statusFilter !== "all") qs.set("status", statusFilter);
      if (platformFilter !== "all") qs.set("platform", platformFilter);
      if (debouncedSearch.trim()) qs.set("search", debouncedSearch.trim());
      qs.set("page", String(page));
      qs.set("limit", "24");
      return apiRequest<{
        posts: Post[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
      }>(`/posts?${qs.toString()}`);
    },
    enabled: Boolean(activeBusiness),
  });

  const detailQuery = useQuery({
    queryKey: ["post", selectedPostId],
    queryFn: () =>
      apiRequest<{
        post: Post;
        versions: PostVersion[];
        approvalHistory: ApprovalHistoryItem[];
      }>(`/posts/${selectedPostId}`),
    enabled: Boolean(selectedPostId),
  });

  useEffect(() => {
    const p = detailQuery.data?.post;
    if (!p) {
      setDraft(null);
      return;
    }
    setDraft({
      title: p.title,
      platform: p.platform,
      contentFormat: p.contentFormat,
      headline: p.headline,
      caption: p.caption,
      hashtags: p.hashtags,
      cta: p.cta,
      contentAngle: p.contentAngle,
      summary: p.summary,
      suggestedTime: p.suggestedTime,
      aiRationale: p.aiRationale,
      factualClaims: p.factualClaims,
      mediaUrls: p.mediaUrls,
    });
    const baseDt = p.scheduledAt ? new Date(p.scheduledAt) : new Date(Date.now() + 60 * 60 * 1000);
    setScheduleInput(dateToZonedInput(baseDt, userTimezone));
  }, [detailQuery.data?.post, userTimezone]);

  const invalidateAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ["posts"] });
    await queryClient.invalidateQueries({ queryKey: ["post", selectedPostId] });
    await queryClient.invalidateQueries({ queryKey: ["analytics"] });
    await queryClient.invalidateQueries({ queryKey: ["publishing"] });
  };

  const saveEditMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ post: Post; approvalInvalidated: boolean }>(`/posts/${selectedPostId}`, {
        method: "PATCH",
        body: JSON.stringify(draft),
      }),
    onSuccess: async (res) => {
      await invalidateAll();
      toast({
        title: res.approvalInvalidated
          ? "Saved — previous approval invalidated"
          : "Post updated",
        description: res.approvalInvalidated
          ? "Because content changed, status returned to Draft and requires re-approval."
          : `Saved version v${res.post.currentVersion}`,
        variant: res.approvalInvalidated ? "info" : "success",
      });
    },
    onError: (err) => {
      toast({
        title: "Save failed",
        description: err instanceof Error ? err.message : "Could not update post",
        variant: "error",
      });
    },
  });

  const restoreVersionMutation = useMutation({
    mutationFn: (versionNumber: number) =>
      apiRequest<{ post: Post; approvalInvalidated: boolean }>(
        `/posts/${selectedPostId}/versions/${versionNumber}/restore`,
        { method: "POST" }
      ),
    onSuccess: async (res) => {
      await invalidateAll();
      toast({
        title: `Restored into v${res.post.currentVersion}`,
        variant: res.approvalInvalidated ? "info" : "success",
      });
    },
    onError: (err) => {
      toast({
        title: "Restore failed",
        description: err instanceof Error ? err.message : "Could not restore version",
        variant: "error",
      });
    },
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ post: Post }>(`/posts/${id}/duplicate`, { method: "POST" }),
    onSuccess: async (res) => {
      await invalidateAll();
      setSelectedPostId(res.post._id);
      setSearchParams({ postId: res.post._id });
      toast({ title: "Duplicated as new draft", variant: "success" });
    },
    onError: (err) => {
      toast({
        title: "Duplicate failed",
        description: err instanceof Error ? err.message : "Could not duplicate post",
        variant: "error",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/posts/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      setDeleteTarget(null);
      setSelectedPostId(null);
      setSearchParams({});
      await invalidateAll();
      toast({ title: "Post deleted", variant: "success" });
    },
    onError: (err) => {
      toast({
        title: "Delete failed",
        description: err instanceof Error ? err.message : "Could not delete post",
        variant: "error",
      });
    },
  });

  const approvalMutation = useMutation({
    mutationFn: async (params: {
      endpoint: "submit" | "approve" | "reject";
      body: Record<string, unknown>;
    }) =>
      apiRequest(`/posts/${selectedPostId}/${params.endpoint}`, {
        method: "POST",
        body: JSON.stringify(params.body),
      }),
    onSuccess: async () => {
      await invalidateAll();
      toast({ title: "Approval status updated", variant: "success" });
    },
    onError: (err) => {
      toast({
        title: "Action blocked",
        description: err instanceof Error ? err.message : "Failed",
        variant: "error",
      });
    },
  });

  const scheduleMutation = useMutation({
    mutationFn: (immediate: boolean) => {
      const targetUtc = immediate
        ? new Date()
        : zonedInputToUtcDate(scheduleInput, userTimezone);
      return apiRequest(
        immediate ? `/posts/${selectedPostId}/publish-now` : `/posts/${selectedPostId}/schedule`,
        {
          method: "POST",
          body: immediate
            ? undefined
            : JSON.stringify({
                scheduledAt: targetUtc.toISOString(),
                timezone: userTimezone,
              }),
        }
      );
    },
    onSuccess: async (_res, immediate) => {
      await invalidateAll();
      toast({
        title: immediate ? "Queued for immediate publishing" : "Scheduled in BullMQ",
        description: "Track execution status in Publishing History.",
        variant: "success",
      });
    },
    onError: (err) => {
      toast({
        title: "Publishing blocked",
        description: err instanceof Error ? err.message : "Cannot schedule post",
        variant: "error",
      });
    },
  });

  const cancelScheduleMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/posts/${id}/cancel`, { method: "POST" }),
    onSuccess: async () => {
      await invalidateAll();
      toast({ title: "Schedule cancelled", description: "Post returned to Approved.", variant: "info" });
    },
    onError: (err) => {
      toast({
        title: "Cancel failed",
        description: err instanceof Error ? err.message : "Could not cancel schedule",
        variant: "error",
      });
    },
  });

  if (!activeBusiness) {
    return (
      <EmptyState
        icon={FolderKanban}
        title="Select or create a Brand Workspace first"
        description="Your Content Library is scoped per Brand Workspace."
        actionLabel="Create Brand Workspace"
        onAction={() => navigate("/onboarding")}
      />
    );
  }

  const posts = postsQuery.data?.posts || [];
  const pagination = postsQuery.data?.pagination;
  const activePost = detailQuery.data?.post;
  const flaggedClaimsCount =
    activePost?.factualClaims.filter(
      (c) =>
        c.source === "unverified" ||
        c.status === "unsupported" ||
        c.status === "high_risk" ||
        c.status === "needs_review" ||
        Boolean(c.warning)
    ).length ?? 0;
  const isLocked = activePost
    ? ["queued", "processing", "published"].includes(activePost.status)
    : false;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Editorial Archive"
        title="Content Library"
        description="Search, edit, version, approve, duplicate, and schedule every social post."
        actions={
          <Button onClick={() => navigate("/studio")}>
            <Plus className="h-4 w-4" />
            Create in Studio
          </Button>
        }
      />

      {/* Filter Bar */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-12 rounded-lg border border-border bg-surface p-3.5 shadow-editorial">
        <div className="relative sm:col-span-2 md:col-span-6">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, headline, or caption..."
            className="pl-9"
          />
        </div>
        <div className="md:col-span-3">
          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v);
              setPage(1);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="pending_approval">Pending Approval</SelectItem>
              <SelectItem value="approved">Approved</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
              <SelectItem value="scheduled">Scheduled</SelectItem>
              <SelectItem value="published">Published</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="md:col-span-3">
          <Select
            value={platformFilter}
            onValueChange={(v) => {
              setPlatformFilter(v);
              setPage(1);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="All platforms" />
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
      </div>

      {postsQuery.isLoading ? (
        <LoadingState label="Loading content library..." />
      ) : postsQuery.error ? (
        <ErrorState
          message={postsQuery.error instanceof Error ? postsQuery.error.message : "Failed to load"}
          onRetry={() => void postsQuery.refetch()}
        />
      ) : posts.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No matching posts found"
          description="Try clearing filters or generate fresh platform-tailored copy in AI Content Studio."
          actionLabel="Open AI Content Studio"
          onAction={() => navigate("/studio")}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {posts.map((post) => (
              <PostPreview
                key={post._id}
                post={post}
                onClick={() => {
                  setSelectedPostId(post._id);
                  setSearchParams({ postId: post._id });
                }}
              />
            ))}
          </div>

          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-muted-foreground tabular-nums">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} posts)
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

      {/* Post Inspector & Editor Modal */}
      <Dialog
        open={Boolean(selectedPostId)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedPostId(null);
            setSearchParams({});
          }
        }}
      >
        <DialogContent className="w-[95vw] max-w-5xl">
          <DialogHeader>
            <DialogTitle>{activePost?.title || "Post Inspector"}</DialogTitle>
            <DialogDescription>
              Edit content, inspect live platform layout, manage approval, or queue for publishing.
            </DialogDescription>
          </DialogHeader>

          {detailQuery.isLoading ? (
            <LoadingState label="Loading post details..." />
          ) : detailQuery.isError ? (
            <ErrorState
              message={
                detailQuery.error instanceof Error
                  ? detailQuery.error.message
                  : "Could not load post details"
              }
              onRetry={() => void detailQuery.refetch()}
            />
          ) : !activePost || !draft ? (
            <LoadingState label="Loading post details..." />
          ) : (
            <Tabs defaultValue="edit" className="w-full">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <TabsList>
                  <TabsTrigger value="edit">Edit & Preview</TabsTrigger>
                  <TabsTrigger value="approval">
                    Approval ({detailQuery.data?.approvalHistory.length || 0})
                  </TabsTrigger>
                  <TabsTrigger value="versions">
                    Versions ({detailQuery.data?.versions.length || 0})
                  </TabsTrigger>
                </TabsList>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => duplicateMutation.mutate(activePost._id)}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Duplicate
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => setDeleteTarget(activePost)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </Button>
                </div>
              </div>

              <TabsContent value="edit" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="lg:col-span-7 min-w-0 space-y-4">
                  <ContentEditor
                    value={draft}
                    onChange={setDraft}
                    businessId={activeBusiness._id}
                    readOnly={isLocked}
                  />
                  {!isLocked && (
                    <div className="flex justify-end">
                      <Button
                        disabled={saveEditMutation.isPending}
                        onClick={() => saveEditMutation.mutate()}
                      >
                        <Save className="h-4 w-4" />
                        {saveEditMutation.isPending ? "Saving..." : "Save Changes"}
                      </Button>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 min-w-0 space-y-4">
                  <PlatformPreview
                    platform={draft.platform}
                    brandName={activeBusiness.name}
                    brandSubtitle={activeBusiness.industry}
                    headline={draft.headline}
                    caption={draft.caption}
                    hashtags={draft.hashtags}
                    cta={draft.cta}
                    contentFormat={draft.contentFormat}
                    mediaUrls={draft.mediaUrls}
                  />

                  {/* Scheduling Box */}
                  <div className="rounded-lg border border-border bg-muted/40 p-4 space-y-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Publishing & Schedule ({userTimezone})
                    </p>
                    {activePost.status !== "approved" &&
                    activePost.status !== "scheduled" &&
                    activePost.status !== "queued" ? (
                      <p className="text-xs text-muted-foreground">
                        Approve this post in the Approval tab before scheduling or publishing.
                      </p>
                    ) : (
                      <>
                        <div className="space-y-1.5">
                          <Label htmlFor="lib-schedule">
                            Schedule Date & Time ({userTimezone})
                          </Label>
                          <Input
                            id="lib-schedule"
                            type="datetime-local"
                            value={scheduleInput}
                            onChange={(e) => setScheduleInput(e.target.value)}
                          />
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={scheduleMutation.isPending || !scheduleInput}
                            onClick={() => scheduleMutation.mutate(false)}
                          >
                            <CalendarClock className="h-3.5 w-3.5" />
                            Schedule Post
                          </Button>
                          <Button
                            size="sm"
                            disabled={scheduleMutation.isPending}
                            onClick={() => scheduleMutation.mutate(true)}
                          >
                            <Rocket className="h-3.5 w-3.5" />
                            Publish Now
                          </Button>
                          {(activePost.status === "scheduled" ||
                            activePost.status === "queued") && (
                            <Button
                              size="sm"
                              variant="danger"
                              disabled={cancelScheduleMutation.isPending}
                              onClick={() => cancelScheduleMutation.mutate(activePost._id)}
                            >
                              <Ban className="h-3.5 w-3.5" />
                              Cancel Schedule
                            </Button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="approval">
                <ApprovalPanel
                  post={activePost}
                  history={detailQuery.data?.approvalHistory || []}
                  userRole={user?.role || "owner"}
                  isPending={approvalMutation.isPending}
                  onSubmitForApproval={(comment) =>
                    approvalMutation.mutate({ endpoint: "submit", body: { comment } })
                  }
                  onApprove={(comment) => {
                    if (flaggedClaimsCount > 0) {
                      setPendingWarningConfirm({ comment, flaggedCount: flaggedClaimsCount });
                      return;
                    }
                    approvalMutation.mutate({ endpoint: "approve", body: { comment } });
                  }}
                  onReject={(reason, actionType) =>
                    approvalMutation.mutate({
                      endpoint: "reject",
                      body: { reason, actionType },
                    })
                  }
                />
              </TabsContent>

              <TabsContent value="versions">
                <div className="space-y-3 max-h-[420px] overflow-y-auto">
                  {(detailQuery.data?.versions || []).map((v) => (
                    <div
                      key={v._id}
                      className="rounded-md border border-border bg-muted/40 p-3.5 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between text-xs gap-2">
                        <span className="font-bold text-foreground">
                          Version v{v.versionNumber}
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-muted-foreground tabular-nums">
                            {formatDateTime(v.createdAt, userTimezone)}
                          </span>
                          {!isLocked && v.versionNumber !== activePost.currentVersion && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={restoreVersionMutation.isPending}
                              onClick={() => restoreVersionMutation.mutate(v.versionNumber)}
                            >
                              <RotateCcw className="h-3 w-3" />
                              Restore
                            </Button>
                          )}
                        </div>
                      </div>
                      {v.changeNote && (
                        <p className="text-[11px] text-accent font-medium">{v.changeNote}</p>
                      )}
                      <p className="text-xs text-foreground/90 whitespace-pre-line">
                        {v.caption}
                      </p>
                    </div>
                  ))}
                </div>
              </TabsContent>
            </Tabs>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete post permanently?"
        description={`"${deleteTarget?.title}" will be removed from your library and any pending scheduled job will be cancelled.`}
        confirmLabel="Delete Post"
        variant="danger"
        isPending={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget._id)}
      />

      <ConfirmationDialog
        open={Boolean(pendingWarningConfirm)}
        onOpenChange={(open) => !open && setPendingWarningConfirm(null)}
        title="Approve post with flagged claims?"
        description={`This post has ${pendingWarningConfirm?.flaggedCount || 0} unverified or flagged claim(s). Confirm only if you have manually verified them against official brand sources.`}
        confirmLabel="Confirm & Approve"
        isPending={approvalMutation.isPending}
        onConfirm={() => {
          if (!pendingWarningConfirm) return;
          const comment = pendingWarningConfirm.comment;
          setPendingWarningConfirm(null);
          approvalMutation.mutate({ endpoint: "approve", body: { comment } });
        }}
      />
    </div>
  );
}
