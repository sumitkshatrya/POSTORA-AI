import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Send,
  Sparkles,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ActivityTimeline } from "@/components/shared/ActivityTimeline";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { PageHeader } from "@/components/shared/PageHeader";
import { PlatformBadge } from "@/components/shared/PlatformBadge";
import { StatCard } from "@/components/shared/StatCard";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import { formatDateTime, PLATFORM_LABELS } from "@/lib/utils";
import type { AnalyticsOverview } from "@/types";

export function DashboardPage() {
  const { user, activeBusiness } = useAuth();
  const navigate = useNavigate();

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["analytics", "overview", activeBusiness?._id],
    queryFn: () =>
      apiRequest<AnalyticsOverview>(
        `/analytics/overview${activeBusiness ? `?businessId=${activeBusiness._id}` : ""}`
      ),
    enabled: Boolean(activeBusiness),
  });

  if (!activeBusiness) {
    return (
      <EmptyState
        icon={Sparkles}
        title="No Brand Workspace selected"
        description="Create your first Brand Workspace to unlock AI Content Studio, approvals, and automated scheduling."
        actionLabel="Create Brand Workspace"
        onAction={() => navigate("/onboarding")}
      />
    );
  }

  if (isLoading) return <LoadingState label="Loading your command center..." />;
  if (error) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : "Failed to load dashboard"}
        onRetry={() => void refetch()}
      />
    );
  }

  const totals = data?.totals;
  const isBrandEmpty = (totals?.totalPosts ?? 0) === 0;
  const chartData = (data?.platformDistribution || []).map((item) => ({
    name: PLATFORM_LABELS[item.platform],
    posts: item.count,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={activeBusiness ? activeBusiness.name : "Creative Command Center"}
        title={`${greeting}, ${user?.name?.split(" ")[0] || "Creator"}.`}
        description={
          activeBusiness
            ? `Grounded in ${activeBusiness.industry} · Timezone: ${user?.timezone || "UTC"}`
            : "Create a Brand Workspace to start generating grounded content."
        }
        actions={
          <>
            <Button variant="outline" onClick={() => navigate("/calendar")}>
              <CalendarClock className="h-4 w-4" />
              Open Calendar
            </Button>
            <Button onClick={() => navigate("/studio")}>
              <Sparkles className="h-4 w-4" />
              Create in AI Studio
            </Button>
          </>
        }
      />

      {activeBusiness?.isDemo && (
        <div className="rounded-md border border-amber-brand/40 bg-amber-brand/10 px-4 py-2.5 text-xs text-foreground flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Demo Workspace Active:</strong> Records shown in{" "}
            <em>{activeBusiness.name}</em> are clearly marked sandbox demo data.
          </span>
          <Button size="sm" variant="outline" onClick={() => navigate("/brand")}>
            Create Your Own Brand
          </Button>
        </div>
      )}

      {/* Real-data KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div
          role="button"
          tabIndex={0}
          onClick={() => navigate("/approvals")}
          onKeyDown={(e) => e.key === "Enter" && navigate("/approvals")}
          className="cursor-pointer"
        >
          <StatCard
            label="Awaiting Approval"
            value={totals?.pendingApproval ?? 0}
            hint="Posts pending reviewer decision"
            icon={Clock}
            tone="amber"
            className="hover:border-accent/50"
          />
        </div>
        <div
          role="button"
          tabIndex={0}
          onClick={() => navigate("/calendar")}
          onKeyDown={(e) => e.key === "Enter" && navigate("/calendar")}
          className="cursor-pointer"
        >
          <StatCard
            label="Scheduled & Queued"
            value={totals?.scheduledPosts ?? 0}
            hint="Approved items in BullMQ timeline"
            icon={CalendarClock}
            tone="accent"
            className="hover:border-accent/50"
          />
        </div>
        <div
          role="button"
          tabIndex={0}
          onClick={() => navigate("/analytics")}
          onKeyDown={(e) => e.key === "Enter" && navigate("/analytics")}
          className="cursor-pointer"
        >
          <StatCard
            label="Published Posts"
            value={totals?.publishedPosts ?? 0}
            hint={
              totals?.approvalRate !== null && totals?.approvalRate !== undefined
                ? `${totals.approvalRate}% approval pass rate`
                : "No approval decisions yet"
            }
            icon={CheckCircle2}
            tone="success"
            className="hover:border-accent/50"
          />
        </div>
        <div
          role="button"
          tabIndex={0}
          onClick={() => navigate("/history")}
          onKeyDown={(e) => e.key === "Enter" && navigate("/history")}
          className="cursor-pointer"
        >
          <StatCard
            label="Failed Jobs"
            value={totals?.failedPosts ?? 0}
            hint="Eligible for retry in Publishing History"
            icon={AlertTriangle}
            tone={(totals?.failedPosts ?? 0) > 0 ? "danger" : "default"}
            className="hover:border-accent/50"
          />
        </div>
      </div>

      {isBrandEmpty ? (
        <EmptyState
          icon={Sparkles}
          title="Your editorial pipeline is ready"
          description="You haven't created any posts in this workspace yet. Open the AI Content Studio to generate platform-native drafts grounded in your Business Profile."
          actionLabel="Launch AI Content Studio"
          onAction={() => navigate("/studio")}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Upcoming Publishing Timeline */}
          <section className="lg:col-span-7 min-w-0 rounded-lg border border-border bg-surface p-4 sm:p-5 shadow-editorial space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-foreground">
                  Upcoming Publishing Timeline
                </h2>
                <p className="text-xs text-muted-foreground">
                  Approved posts queued for automated delivery
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => navigate("/calendar")}>
                View all <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>

            {data?.upcomingPosts && data.upcomingPosts.length > 0 ? (
              <ul className="divide-y divide-border">
                {data.upcomingPosts.map((post) => (
                  <li
                    key={post._id}
                    onClick={() => navigate(`/library?postId=${post._id}`)}
                    className="py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between cursor-pointer hover:bg-muted/30 rounded px-2 -mx-2 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <PlatformBadge platform={post.platform} />
                        <StatusBadge status={post.status} />
                      </div>
                      <p className="mt-1.5 text-sm font-semibold text-foreground truncate">
                        {post.title}
                      </p>
                    </div>
                    <div className="text-left sm:text-right shrink-0">
                      <p className="text-xs font-medium text-foreground tabular-nums">
                        {formatDateTime(post.scheduledAt, post.timezone)}
                      </p>
                      <p className="text-[11px] text-muted-foreground">{post.timezone}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={Send}
                title="No upcoming scheduled posts"
                description="Approve a draft and assign a slot in the Publishing Calendar."
                actionLabel="Review Approval Center"
                onAction={() => navigate("/approvals")}
                className="py-8"
              />
            )}
          </section>

          {/* Platform Distribution Chart */}
          <section className="lg:col-span-5 min-w-0 rounded-lg border border-border bg-surface p-4 sm:p-5 shadow-editorial space-y-4">
            <div>
              <h2 className="text-base font-bold text-foreground">Platform Distribution</h2>
              <p className="text-xs text-muted-foreground">
                Real post volume across connected social channels
              </p>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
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
          </section>

          {/* Recent Workspace Activity */}
          <section className="lg:col-span-12 min-w-0 rounded-lg border border-border bg-surface p-4 sm:p-5 shadow-editorial space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-foreground">Recent Activity</h2>
                <p className="text-xs text-muted-foreground">
                  Audited drafts, approvals, edits, and publishing runs
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => navigate("/history")}>
                Publishing logs <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
            <ActivityTimeline items={data?.recentActivity || []} timezone={user?.timezone} />
          </section>
        </div>
      )}
    </div>
  );
}
