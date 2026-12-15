import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Download,
  FileText,
  ShieldCheck,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { PlatformBadge } from "@/components/shared/PlatformBadge";
import { StatCard } from "@/components/shared/StatCard";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import { formatDateTime, PLATFORM_LABELS } from "@/lib/utils";
import type { AnalyticsOverview } from "@/types";

export function AnalyticsPage() {
  const { activeBusiness, user } = useAuth();
  const navigate = useNavigate();
  const [days, setDays] = useState("30");

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["analytics", "overview", activeBusiness?._id, days],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (activeBusiness) qs.set("businessId", activeBusiness._id);
      qs.set("days", days);
      return apiRequest<AnalyticsOverview>(`/analytics/overview?${qs.toString()}`);
    },
    enabled: Boolean(activeBusiness),
  });

  if (!activeBusiness) {
    return (
      <EmptyState
        icon={BarChart3}
        title="Select or create a Brand Workspace first"
        description="Analytics telemetry is isolated per Brand Workspace."
        actionLabel="Create Brand Workspace"
        onAction={() => navigate("/onboarding")}
      />
    );
  }

  if (isLoading) return <LoadingState label="Computing real workspace analytics..." />;
  if (error) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : "Failed to load analytics"}
        onRetry={() => void refetch()}
      />
    );
  }

  const totals = data?.totals;
  const platformData = (data?.platformDistribution || []).map((row) => ({
    name: PLATFORM_LABELS[row.platform],
    posts: row.count,
  }));

  const exportPublishedCsv = () => {
    const rows = data?.recentPublished || [];
    const header = ["Platform", "ProviderMode", "ExternalPostId", "PublishedAt", "Caption"];
    const lines = [
      header.join(","),
      ...rows.map((r) =>
        [
          r.platform,
          r.providerMode,
          r.externalPostId,
          r.publishedAt,
          `"${(r.snapshotCaption || "").replace(/"/g, '""').replace(/\r?\n/g, " ")}"`,
        ].join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `postora-analytics-${activeBusiness.name.toLowerCase().replace(/\s+/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Verified Workspace Telemetry"
        title="Analytics"
        description="Metrics below are computed strictly from stored posts, approval decisions, and publishing jobs—never fabricated."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select value={days} onValueChange={setDays}>
              <SelectTrigger className="w-[140px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="7">Last 7 days</SelectItem>
                <SelectItem value="30">Last 30 days</SelectItem>
                <SelectItem value="90">Last 90 days</SelectItem>
              </SelectContent>
            </Select>
            {(data?.recentPublished?.length || 0) > 0 && (
              <Button variant="outline" onClick={exportPublishedCsv}>
                <Download className="h-4 w-4" />
                Export CSV
              </Button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Total Posts" value={totals?.totalPosts ?? 0} icon={FileText} />
        <StatCard
          label="Published"
          value={totals?.publishedPosts ?? 0}
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          label="Scheduled"
          value={totals?.scheduledPosts ?? 0}
          icon={CalendarClock}
          tone="accent"
        />
        <StatCard
          label="Failed"
          value={totals?.failedPosts ?? 0}
          icon={AlertTriangle}
          tone={(totals?.failedPosts ?? 0) > 0 ? "danger" : "default"}
        />
        <StatCard
          label="Approval Rate"
          value={
            totals?.approvalRate !== null && totals?.approvalRate !== undefined
              ? `${totals.approvalRate}%`
              : "N/A"
          }
          hint={`${totals?.approvalDecisionsCount ?? 0} reviewed decision(s)`}
          icon={ShieldCheck}
          tone="amber"
        />
      </div>

      {(totals?.totalPosts ?? 0) === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No analytics data recorded yet"
          description="Create, approve, and publish posts in this workspace to see real publishing cadence and platform distribution."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 min-w-0 rounded-lg border border-border bg-surface p-4 sm:p-5 shadow-editorial space-y-4">
            <div>
              <h2 className="text-base font-bold text-foreground">
                Publishing Activity (Last {days} Days)
              </h2>
              <p className="text-xs text-muted-foreground">
                Daily posts created, scheduled, and published
              </p>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={data?.activityOverTime || []}
                  margin={{ top: 10, right: 12, left: -20, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--bg-surface)",
                      border: "1px solid var(--border-subtle)",
                      borderRadius: "6px",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="created"
                    stroke="var(--brand-accent)"
                    fill="var(--brand-accent)"
                    fillOpacity={0.14}
                    strokeWidth={2}
                    name="Created"
                  />
                  <Area
                    type="monotone"
                    dataKey="published"
                    stroke="var(--status-success)"
                    fill="var(--status-success)"
                    fillOpacity={0.14}
                    strokeWidth={2}
                    name="Published"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5 min-w-0 rounded-lg border border-border bg-surface p-4 sm:p-5 shadow-editorial space-y-4">
            <div>
              <h2 className="text-base font-bold text-foreground">Platform Mix</h2>
              <p className="text-xs text-muted-foreground">
                Post allocation across Instagram, Facebook, LinkedIn, and X
              </p>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={platformData} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: "var(--text-secondary)", fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: "var(--text-secondary)", fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--bg-surface)",
                      border: "1px solid var(--border-subtle)",
                      borderRadius: "6px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="posts" fill="var(--brand-accent)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-12 min-w-0 rounded-lg border border-border bg-surface p-4 sm:p-5 shadow-editorial space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-foreground">Published Output Ledger</h2>
                <p className="text-xs text-muted-foreground">
                  Engagement metrics only appear when supplied by a live connected platform API.
                </p>
              </div>
            </div>

            {data?.recentPublished && data.recentPublished.length > 0 ? (
              <div className="divide-y divide-border">
                {data.recentPublished.map((item) => (
                  <div
                    key={item._id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <PlatformBadge platform={item.platform} />
                        <span className="text-[11px] font-mono rounded bg-muted px-1.5 py-0.5 text-muted-foreground">
                          {item.providerMode} · {item.externalPostId}
                        </span>
                        {item.metrics?.source === "platform_api" && (
                          <span className="text-[11px] font-mono rounded bg-success-soft text-success px-1.5 py-0.5">
                            {item.metrics.impressions ?? 0} impr · {item.metrics.likes ?? 0} likes ·{" "}
                            {item.metrics.comments ?? 0} comments
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-foreground line-clamp-1">
                        {item.snapshotCaption}
                      </p>
                    </div>
                    <div className="text-xs text-muted-foreground tabular-nums shrink-0">
                      {formatDateTime(item.publishedAt, user?.timezone)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground py-4">
                No published posts yet in this workspace.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
