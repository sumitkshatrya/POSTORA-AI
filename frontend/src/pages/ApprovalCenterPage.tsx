import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckSquare, ExternalLink, ShieldAlert } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ApprovalPanel } from "@/components/shared/ApprovalPanel";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { PlatformBadge } from "@/components/shared/PlatformBadge";
import { PlatformPreview } from "@/components/shared/PlatformPreview";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import type { ApprovalHistoryItem, Post, PostVersion } from "@/types";

const FILTER_TABS = [
  { value: "pending_approval", label: "Pending Review" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "draft", label: "Drafts" },
] as const;

export function ApprovalCenterPage() {
  const { activeBusiness, user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [statusTab, setStatusTab] = useState<string>("pending_approval");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pendingWarningConfirm, setPendingWarningConfirm] = useState<{
    comment?: string;
    flaggedCount: number;
  } | null>(null);

  const listQuery = useQuery({
    queryKey: ["posts", "approvals", activeBusiness?._id, statusTab],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (activeBusiness) qs.set("businessId", activeBusiness._id);
      qs.set("status", statusTab);
      qs.set("limit", "40");
      return apiRequest<{ posts: Post[] }>(`/posts?${qs.toString()}`);
    },
    enabled: Boolean(activeBusiness),
  });

  const posts = listQuery.data?.posts || [];
  const activeId =
    selectedId && posts.some((p) => p._id === selectedId)
      ? selectedId
      : posts[0]?._id || null;

  const detailQuery = useQuery({
    queryKey: ["post", activeId],
    queryFn: () =>
      apiRequest<{
        post: Post;
        versions: PostVersion[];
        approvalHistory: ApprovalHistoryItem[];
      }>(`/posts/${activeId}`),
    enabled: Boolean(activeId),
  });

  const actionMutation = useMutation({
    mutationFn: (params: {
      endpoint: "submit" | "approve" | "reject";
      body: Record<string, unknown>;
    }) =>
      apiRequest(`/posts/${activeId}/${params.endpoint}`, {
        method: "POST",
        body: JSON.stringify(params.body),
      }),
    onSuccess: async () => {
      setPendingWarningConfirm(null);
      await queryClient.invalidateQueries({ queryKey: ["posts"] });
      await queryClient.invalidateQueries({ queryKey: ["post", activeId] });
      await queryClient.invalidateQueries({ queryKey: ["analytics"] });
      toast({ title: "Approval decision recorded", variant: "success" });
    },
    onError: (err) => {
      toast({
        title: "Approval error",
        description: err instanceof Error ? err.message : "Operation failed",
        variant: "error",
      });
    },
  });

  if (!activeBusiness) {
    return (
      <EmptyState
        icon={CheckSquare}
        title="Select or create a Brand Workspace first"
        description="Approval queues are isolated per Brand Workspace."
        actionLabel="Create Brand Workspace"
        onAction={() => navigate("/onboarding")}
      />
    );
  }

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

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Governance Gate"
        title="Approval Center"
        description="Only currently approved posts can enter the publishing queue. Rejected or edited posts are automatically blocked."
      />

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {FILTER_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => {
              setStatusTab(tab.value);
              setSelectedId(null);
            }}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors border ${
              statusTab === tab.value
                ? "border-accent bg-accent-soft text-accent"
                : "border-border bg-surface text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {listQuery.isLoading ? (
        <LoadingState label="Loading approval queue..." />
      ) : listQuery.error ? (
        <ErrorState
          message={listQuery.error instanceof Error ? listQuery.error.message : "Failed to load"}
          onRetry={() => void listQuery.refetch()}
        />
      ) : posts.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title={`No posts in '${statusTab.replace("_", " ")}'`}
          description="Submit drafts from AI Content Studio or Content Library to review and approve them here."
          actionLabel="Go to AI Studio"
          onAction={() => navigate("/studio")}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Queue List */}
          <div className="lg:col-span-4 min-w-0 space-y-2.5">
            {posts.map((post) => {
              const isSelected = post._id === activeId;
              const hasWarnings = post.factualClaims.some(
                (c) =>
                  c.source === "unverified" ||
                  c.status === "unsupported" ||
                  c.status === "high_risk" ||
                  Boolean(c.warning)
              );
              return (
                <button
                  key={post._id}
                  type="button"
                  onClick={() => setSelectedId(post._id)}
                  className={`w-full text-left rounded-lg border p-4 transition-all ${
                    isSelected
                      ? "border-accent bg-surface shadow-elevated"
                      : "border-border bg-surface/70 hover:bg-surface"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <PlatformBadge platform={post.platform} />
                    <StatusBadge status={post.status} />
                  </div>
                  <p className="mt-2.5 text-sm font-bold text-foreground line-clamp-1">
                    {post.title}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
                    {post.caption}
                  </p>
                  {hasWarnings && (
                    <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#9c6f0d] dark:text-amber-brand">
                      <ShieldAlert className="h-3 w-3" />
                      Flagged claim needs review
                    </p>
                  )}
                </button>
              );
            })}
          </div>

          {/* Selected Post Review */}
          <div className="lg:col-span-8 min-w-0">
            {detailQuery.isLoading ? (
              <LoadingState label="Loading review details..." />
            ) : detailQuery.isError ? (
              <ErrorState
                message={
                  detailQuery.error instanceof Error
                    ? detailQuery.error.message
                    : "Could not load review details"
                }
                onRetry={() => void detailQuery.refetch()}
              />
            ) : !activePost ? (
              <LoadingState label="Loading review details..." />
            ) : (
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                <div className="xl:col-span-6 min-w-0 space-y-4">
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full sm:w-auto"
                      onClick={() => navigate(`/library?postId=${activePost._id}`)}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Edit in Content Library
                    </Button>
                  </div>
                  <PlatformPreview
                    platform={activePost.platform}
                    brandName={activeBusiness.name}
                    brandSubtitle={activeBusiness.industry}
                    headline={activePost.headline}
                    caption={activePost.caption}
                    hashtags={activePost.hashtags}
                    cta={activePost.cta}
                    contentFormat={activePost.contentFormat}
                    mediaUrls={activePost.mediaUrls}
                  />
                </div>
                <div className="xl:col-span-6 min-w-0 space-y-4">
                  {activePost.factualClaims.length > 0 && (
                    <div className="rounded-lg border border-border bg-surface p-4 space-y-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Factual Claims Audit
                      </p>
                      <ul className="space-y-2 text-xs">
                        {activePost.factualClaims.map((c, idx) => (
                          <li key={idx} className="leading-relaxed">
                            <span className="font-medium text-foreground">{c.claim}</span>{" "}
                            <span className="font-mono text-[10px] uppercase text-muted-foreground">
                              [{c.status || c.source}]
                            </span>
                            {(c.warning || c.explanation) && (
                              <p className="text-[#9c6f0d] dark:text-amber-brand font-medium">
                                {c.warning || c.explanation}
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <ApprovalPanel
                    post={activePost}
                    history={detailQuery.data?.approvalHistory || []}
                    userRole={user?.role || "owner"}
                    isPending={actionMutation.isPending}
                    onSubmitForApproval={(comment) =>
                      actionMutation.mutate({ endpoint: "submit", body: { comment } })
                    }
                    onApprove={(comment) => {
                      if (flaggedClaimsCount > 0) {
                        setPendingWarningConfirm({
                          comment,
                          flaggedCount: flaggedClaimsCount,
                        });
                        return;
                      }
                      actionMutation.mutate({ endpoint: "approve", body: { comment } });
                    }}
                    onReject={(reason, actionType) =>
                      actionMutation.mutate({
                        endpoint: "reject",
                        body: { reason, actionType },
                      })
                    }
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(pendingWarningConfirm)}
        onOpenChange={(open) => !open && setPendingWarningConfirm(null)}
        title="Approve post with flagged claims?"
        description={`This post has ${pendingWarningConfirm?.flaggedCount || 0} unverified or flagged claim(s). Confirm only if you have manually verified them against official brand sources.`}
        confirmLabel="Confirm & Approve"
        isPending={actionMutation.isPending}
        onConfirm={() => {
          if (!pendingWarningConfirm) return;
          actionMutation.mutate({
            endpoint: "approve",
            body: { comment: pendingWarningConfirm.comment },
          });
        }}
      />
    </div>
  );
}
