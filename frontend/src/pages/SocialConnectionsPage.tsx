import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Link2, Plus, RefreshCw, ShieldCheck, Trash2, Unlink } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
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
import type { SocialAccount, SocialPlatform } from "@/types";

export function SocialConnectionsPage() {
  const { activeBusiness } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const [connectOpen, setConnectOpen] = useState(false);
  const [platform, setPlatform] = useState<SocialPlatform>("instagram");
  const [accountName, setAccountName] = useState("");
  const [handle, setHandle] = useState("");
  const [connectionMode, setConnectionMode] = useState<"mock_sandbox" | "oauth">("mock_sandbox");
  const [externalAccountId, setExternalAccountId] = useState("");
  const [accessToken, setAccessToken] = useState("");

  const oauthSupported = platform === "facebook" || platform === "instagram";

  useEffect(() => {
    const oauthResult = searchParams.get("oauth");
    if (!oauthResult) return;
    if (oauthResult === "connected") {
      toast({
        title: `Connected ${searchParams.get("platform") || "Meta"} via OAuth`,
        variant: "success",
      });
      void queryClient.invalidateQueries({ queryKey: ["social-accounts"] });
    } else if (oauthResult === "error") {
      toast({
        title: "Meta OAuth failed",
        description: searchParams.get("reason") || "Authorization cancelled",
        variant: "error",
      });
    }
    setSearchParams({});
  }, [searchParams, setSearchParams, toast, queryClient]);

  const accountsQuery = useQuery({
    queryKey: ["social-accounts", activeBusiness?._id],
    queryFn: () =>
      apiRequest<{ accounts: SocialAccount[] }>(
        `/social-accounts${activeBusiness ? `?businessId=${activeBusiness._id}` : ""}`
      ),
    enabled: Boolean(activeBusiness),
  });

  const connectMutation = useMutation({
    mutationFn: () =>
      apiRequest("/social-accounts/connect", {
        method: "POST",
        body: JSON.stringify({
          businessId: activeBusiness?._id,
          platform,
          accountName,
          handle,
          connectionMode,
          externalAccountId: externalAccountId || undefined,
          accessToken: connectionMode === "oauth" ? accessToken : undefined,
        }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["social-accounts"] });
      setConnectOpen(false);
      setAccountName("");
      setHandle("");
      setAccessToken("");
      setExternalAccountId("");
      toast({ title: "Social channel connected", variant: "success" });
    },
    onError: (err) => {
      toast({
        title: "Connection failed",
        description: err instanceof Error ? err.message : "Could not connect channel",
        variant: "error",
      });
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/social-accounts/${id}/disconnect`, { method: "PATCH" }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["social-accounts"] });
      toast({ title: "Account disconnected", variant: "info" });
    },
    onError: (err) => {
      toast({
        title: "Disconnect failed",
        description: err instanceof Error ? err.message : "Could not disconnect account",
        variant: "error",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/social-accounts/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["social-accounts"] });
      toast({ title: "Social channel removed", variant: "info" });
    },
    onError: (err) => {
      toast({
        title: "Remove failed",
        description: err instanceof Error ? err.message : "Could not remove social channel",
        variant: "error",
      });
    },
  });

  const startMetaOAuth = async (targetPlatform: "facebook" | "instagram") => {
    if (!activeBusiness) return;
    try {
      const res = await apiRequest<{ url: string }>(
        `/social-accounts/oauth/meta/url?businessId=${activeBusiness._id}&platform=${targetPlatform}`
      );
      window.location.href = res.url;
    } catch (err) {
      toast({
        title: "Meta OAuth unavailable",
        description: err instanceof Error ? err.message : "Backend OAuth credentials not set",
        variant: "error",
      });
    }
  };

  if (!activeBusiness) {
    return (
      <EmptyState
        icon={Link2}
        title="Select or create a Brand Workspace first"
        description="Social accounts are isolated per Brand Workspace."
        actionLabel="Create Brand Workspace"
        onAction={() => navigate("/onboarding")}
      />
    );
  }

  const accounts = accountsQuery.data?.accounts || [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Publishing Channels"
        title="Social Account Connections"
        description="Connect official Meta OAuth channels (Facebook & Instagram) when backend Meta App credentials are configured, or use clearly labelled Mock Sandbox channels."
        actions={
          <Button onClick={() => setConnectOpen(true)}>
            <Plus className="h-4 w-4" />
            Connect Channel
          </Button>
        }
      />

      <div className="rounded-lg border border-border bg-surface p-4 flex items-start gap-3">
        <ShieldCheck className="h-5 w-5 text-accent shrink-0 mt-0.5" />
        <div className="text-xs text-muted-foreground leading-relaxed space-y-1">
          <p>
            <strong className="text-foreground">Integration Status & Encryption:</strong> Any OAuth
            access tokens provided are encrypted with AES-256-GCM before storage and are never
            returned to the browser.
          </p>
          <p>
            <strong>Facebook & Instagram:</strong> Live Graph API publishing supported (requires
            Meta OAuth credentials + public HTTPS media URLs).{" "}
            <strong>LinkedIn & X:</strong> Mock Sandbox simulation only in this release.
          </p>
        </div>
      </div>

      {accountsQuery.isLoading ? (
        <LoadingState label="Loading social channels..." />
      ) : accountsQuery.error ? (
        <ErrorState
          message={accountsQuery.error instanceof Error ? accountsQuery.error.message : "Failed to load"}
          onRetry={() => void accountsQuery.refetch()}
        />
      ) : accounts.length === 0 ? (
        <EmptyState
          icon={Link2}
          title="No social accounts connected to this workspace"
          description="Connect a Sandbox channel to test automated publishing right away, or attach official Meta Graph API credentials."
          actionLabel="Connect Channel"
          onAction={() => setConnectOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {accounts.map((acc) => (
            <div
              key={acc._id}
              className="rounded-lg border border-border bg-surface p-5 shadow-editorial flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <PlatformBadge platform={acc.platform} />
                    <span
                      className={`rounded-sm px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${
                        acc.connectionMode === "oauth"
                          ? "border-success/35 bg-success-soft text-success"
                          : "border-amber-brand/35 bg-amber-brand/10 text-[#9c6f0d] dark:text-amber-brand"
                      }`}
                    >
                      {acc.connectionMode === "oauth" ? "Live OAuth" : "Mock Sandbox"}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-foreground">{acc.accountName}</h3>
                  <p className="text-xs text-muted-foreground font-mono">{acc.handle}</p>
                </div>

                <span
                  className={`text-xs font-semibold capitalize ${
                    acc.status === "connected"
                      ? "text-success"
                      : acc.status === "expired"
                        ? "text-danger"
                        : "text-muted-foreground"
                  }`}
                >
                  {acc.status}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border text-xs text-muted-foreground">
                <span className="font-mono truncate max-w-[180px]">
                  ID: {acc.externalAccountId}
                </span>
                <div className="flex items-center gap-2">
                  {acc.status === "connected" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={disconnectMutation.isPending}
                      onClick={() => disconnectMutation.mutate(acc._id)}
                    >
                      <Unlink className="h-3.5 w-3.5" />
                      Disconnect
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setPlatform(acc.platform);
                        setAccountName(acc.accountName);
                        setHandle(acc.handle);
                        setConnectionMode(
                          acc.platform === "linkedin" || acc.platform === "x"
                            ? "mock_sandbox"
                            : acc.connectionMode
                        );
                        setConnectOpen(true);
                      }}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Reconnect
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Delete ${acc.accountName}`}
                    className="text-danger hover:text-danger"
                    disabled={deleteMutation.isPending}
                    onClick={() => deleteMutation.mutate(acc._id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={connectOpen} onOpenChange={setConnectOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Connect Social Channel</DialogTitle>
            <DialogDescription>
              Choose Mock Sandbox for safe local testing or Official OAuth for Meta Graph API publishing.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              connectMutation.mutate();
            }}
            className="space-y-3.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Platform</Label>
                <Select
                  value={platform}
                  onValueChange={(v) => {
                    const next = v as SocialPlatform;
                    setPlatform(next);
                    if (next === "linkedin" || next === "x") {
                      setConnectionMode("mock_sandbox");
                    }
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="instagram">Instagram</SelectItem>
                    <SelectItem value="facebook">Facebook</SelectItem>
                    <SelectItem value="linkedin">LinkedIn (Sandbox)</SelectItem>
                    <SelectItem value="x">X (Sandbox)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Provider Mode</Label>
                <Select
                  value={connectionMode}
                  onValueChange={(v) => setConnectionMode(v as "mock_sandbox" | "oauth")}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mock_sandbox">Mock Sandbox</SelectItem>
                    <SelectItem value="oauth" disabled={!oauthSupported}>
                      Official OAuth {!oauthSupported ? "(Unavailable)" : ""}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {oauthSupported && connectionMode === "oauth" && (
              <div className="rounded-md border border-border bg-muted/40 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-[11px] text-muted-foreground">
                  Have Meta App OAuth configured?
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void startMetaOAuth(platform as "facebook" | "instagram")}
                >
                  <ExternalLink className="h-3 w-3" />
                  Connect via Meta
                </Button>
              </div>
            )}

            <div className="space-y-1">
              <Label>Account Display Name *</Label>
              <Input
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                placeholder="e.g., Vespera Atelier IG"
                required
              />
            </div>

            <div className="space-y-1">
              <Label>Handle *</Label>
              <Input
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="@yourbrand"
                required
              />
            </div>

            {connectionMode === "oauth" && oauthSupported && (
              <>
                <div className="space-y-1">
                  <Label>Meta Page / IG Business Account ID *</Label>
                  <Input
                    value={externalAccountId}
                    onChange={(e) => setExternalAccountId(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>OAuth Access Token (encrypted on server) *</Label>
                  <Input
                    type="password"
                    value={accessToken}
                    onChange={(e) => setAccessToken(e.target.value)}
                    required
                  />
                </div>
              </>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setConnectOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={connectMutation.isPending}>
                {connectMutation.isPending ? "Connecting..." : "Connect Account"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
