import { useState } from "react";
import { CheckCircle2, Clock, Send, ShieldAlert, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge } from "./StatusBadge";
import { formatDateTime } from "@/lib/utils";
import type { ApprovalHistoryItem, Post, UserRole } from "@/types";

interface ApprovalPanelProps {
  post: Post;
  history: ApprovalHistoryItem[];
  userRole: UserRole;
  isPending?: boolean;
  onSubmitForApproval: (comment?: string) => void;
  onApprove: (comment?: string) => void;
  onReject: (reason: string, actionType: "rejected" | "changes_requested") => void;
}

export function ApprovalPanel({
  post,
  history,
  userRole,
  isPending = false,
  onSubmitForApproval,
  onApprove,
  onReject,
}: ApprovalPanelProps) {
  const [comment, setComment] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [showRejectBox, setShowRejectBox] = useState(false);

  const canReview = userRole === "owner" || userRole === "reviewer";
  const canSubmit = post.status === "draft" || post.status === "rejected";
  const canApprove =
    canReview && (post.status === "pending_approval" || post.status === "draft");
  const canReject =
    canReview && ["pending_approval", "approved", "scheduled"].includes(post.status);

  return (
    <div className="rounded-lg border border-border bg-surface p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Approval Governance
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Version v{post.currentVersion} · Editing an approved post invalidates approval
          </p>
        </div>
        <StatusBadge status={post.status} />
      </div>

      {post.status === "rejected" && post.approvalState?.rejectionReason && (
        <div className="rounded-md border border-danger/35 bg-danger-soft/40 p-3 text-xs text-foreground">
          <p className="font-bold text-danger flex items-center gap-1.5">
            <ShieldAlert className="h-3.5 w-3.5" /> Rejection Note
          </p>
          <p className="mt-1">{post.approvalState.rejectionReason}</p>
        </div>
      )}

      {(canSubmit || canApprove || canReject) && (
        <div className="space-y-3 pt-1">
          <Textarea
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Optional reviewer or editorial note..."
          />
          <div className="flex flex-wrap gap-2">
            {canSubmit && (
              <Button
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={() => {
                  onSubmitForApproval(comment || undefined);
                  setComment("");
                }}
              >
                <Send className="h-3.5 w-3.5" />
                Submit for Approval
              </Button>
            )}
            {canApprove && (
              <Button
                size="sm"
                variant="success"
                disabled={isPending}
                onClick={() => {
                  onApprove(comment || undefined);
                  setComment("");
                }}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Approve v{post.currentVersion}
              </Button>
            )}
            {canReject && (
              <Button
                size="sm"
                variant="danger"
                disabled={isPending}
                onClick={() => setShowRejectBox((v) => !v)}
              >
                <XCircle className="h-3.5 w-3.5" />
                Reject / Request Edits
              </Button>
            )}
          </div>
        </div>
      )}

      {showRejectBox && (
        <div className="rounded-md border border-danger/30 bg-muted/40 p-3 space-y-2">
          <p className="text-xs font-semibold text-foreground">
            Provide reason for rejection (required):
          </p>
          <Textarea
            rows={2}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="e.g., Please verify product pricing claim and shorten intro."
          />
          <div className="flex justify-end gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowRejectBox(false)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant="danger"
              disabled={isPending || rejectReason.trim().length < 3}
              onClick={() => {
                onReject(rejectReason.trim(), "rejected");
                setRejectReason("");
                setShowRejectBox(false);
              }}
            >
              Confirm Rejection
            </Button>
          </div>
        </div>
      )}

      <div className="border-t border-border pt-3">
        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-2.5">
          Audit Trail
        </p>
        {history.length === 0 ? (
          <p className="text-xs text-muted-foreground">No approval events recorded yet.</p>
        ) : (
          <ul className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
            {history.map((item) => (
              <li key={item._id} className="text-xs border-l-2 border-border pl-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground capitalize">
                    {item.action.replace(/_/g, " ")} · v{item.postVersion}
                  </span>
                  <span className="text-[10px] text-muted-foreground inline-flex items-center gap-1 tabular-nums">
                    <Clock className="h-2.5 w-2.5" />
                    {formatDateTime(item.createdAt)}
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground">By {item.actorName}</p>
                {item.comment && (
                  <p className="text-[11px] text-foreground/90 mt-0.5 italic">
                    "{item.comment}"
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
