import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Images, Trash2, Upload } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import { formatDateTime, resolveAssetUrl } from "@/lib/utils";
import type { MediaAsset } from "@/types";

export function MediaLibraryPage() {
  const { activeBusiness, user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MediaAsset | null>(null);

  const mediaQuery = useQuery({
    queryKey: ["media", activeBusiness?._id],
    queryFn: () =>
      apiRequest<{ assets: MediaAsset[] }>(
        `/media${activeBusiness ? `?businessId=${activeBusiness._id}` : ""}`
      ),
    enabled: Boolean(activeBusiness),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/media/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ["media"] });
      toast({ title: "Media asset removed", variant: "info" });
    },
    onError: (err) => {
      toast({
        title: "Delete failed",
        description: err instanceof Error ? err.message : "Could not delete asset",
        variant: "error",
      });
    },
  });

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeBusiness) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("businessId", activeBusiness._id);
      formData.append("file", file);
      await apiRequest("/media/upload", { method: "POST", body: formData });
      await queryClient.invalidateQueries({ queryKey: ["media"] });
      toast({ title: "Image uploaded", description: file.name, variant: "success" });
    } catch (err) {
      toast({
        title: "Upload failed",
        description: err instanceof Error ? err.message : "Invalid or oversized file",
        variant: "error",
      });
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  if (!activeBusiness) {
    return (
      <EmptyState
        icon={Images}
        title="Select or create a Brand Workspace first"
        description="Media Library stores validated visual assets per workspace."
        actionLabel="Create Brand Workspace"
        onAction={() => navigate("/onboarding")}
      />
    );
  }

  const assets = mediaQuery.data?.assets || [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`Asset Repository · ${activeBusiness.name}`}
        title="Media Library"
        description="Upload magic-byte validated PNG, JPG, WebP, or GIF assets for previews and social publishing."
        actions={
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent/90">
            <Upload className="h-4 w-4" />
            {uploading ? "Uploading..." : "Upload Image"}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="sr-only"
              onChange={handleUpload}
              disabled={uploading}
            />
          </label>
        }
      />

      {mediaQuery.isLoading ? (
        <LoadingState label="Loading media library..." />
      ) : mediaQuery.error ? (
        <ErrorState
          message={mediaQuery.error instanceof Error ? mediaQuery.error.message : "Failed to load"}
          onRetry={() => void mediaQuery.refetch()}
        />
      ) : assets.length === 0 ? (
        <EmptyState
          icon={Images}
          title="No uploaded media assets yet"
          description="Upload images here or directly from AI Content Studio and Content Library."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {assets.map((asset) => (
            <div
              key={asset._id}
              className="min-w-0 rounded-lg border border-border bg-surface overflow-hidden shadow-editorial flex flex-col"
            >
              <div className="aspect-video bg-muted overflow-hidden border-b border-border">
                <img
                  src={resolveAssetUrl(asset.url)}
                  alt={asset.originalName}
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
              </div>
              <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-foreground truncate">{asset.originalName}</p>
                  <p className="text-[11px] text-muted-foreground font-mono mt-0.5">
                    {(asset.size / 1024).toFixed(1)} KB · {asset.mimeType.replace("image/", "").toUpperCase()}
                  </p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    {formatDateTime(asset.createdAt, user?.timezone)}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-border">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await navigator.clipboard.writeText(resolveAssetUrl(asset.url));
                      toast({ title: "Asset URL copied", variant: "success" });
                    }}
                  >
                    <Copy className="h-3 w-3" />
                    Copy URL
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-danger hover:text-danger"
                    onClick={() => setDeleteTarget(asset)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete media asset?"
        description={`"${deleteTarget?.originalName}" will be deleted from storage. Posts still referencing this URL may show a broken image.`}
        confirmLabel="Delete Asset"
        variant="danger"
        isPending={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget._id)}
      />
    </div>
  );
}
