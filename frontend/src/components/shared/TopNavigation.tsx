import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bell, LogOut, Menu, Moon, Plus, Sparkles, Sun } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { apiRequest } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import type { AnalyticsOverview } from "@/types";

export function TopNavigation({ onOpenMobileMenu }: { onOpenMobileMenu: () => void }) {
  const { user, businesses, activeBusiness, setActiveBusinessId, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [notifOpen, setNotifOpen] = useState(false);

  const overviewQuery = useQuery({
    queryKey: ["analytics", "overview", activeBusiness?._id],
    queryFn: () =>
      apiRequest<AnalyticsOverview>(
        `/analytics/overview${activeBusiness ? `?businessId=${activeBusiness._id}` : ""}`
      ),
    enabled: Boolean(user && activeBusiness),
    staleTime: 30_000,
  });

  const pendingCount = overviewQuery.data?.totals?.pendingApproval ?? 0;
  const failedCount = overviewQuery.data?.totals?.failedPosts ?? 0;
  const alertCount = pendingCount + failedCount;

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-2 sm:gap-3 border-b border-border bg-surface/90 backdrop-blur-md px-3 sm:px-6">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden rounded-md border border-border p-2 text-foreground hover:bg-muted shrink-0"
        >
          <Menu className="h-4 w-4" />
        </button>

        {businesses.length > 0 ? (
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="hidden md:inline text-[11px] font-bold uppercase tracking-wider text-muted-foreground shrink-0">
              Workspace
            </span>
            <Select
              value={activeBusiness?._id || ""}
              onValueChange={(val) => setActiveBusinessId(val)}
            >
              <SelectTrigger className="h-9 w-full max-w-[165px] sm:max-w-[230px] text-xs font-semibold">
                <SelectValue placeholder="Select brand workspace" />
              </SelectTrigger>
              <SelectContent>
                {businesses.map((b) => (
                  <SelectItem key={b._id} value={b._id}>
                    {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : (
          <Button size="sm" variant="outline" onClick={() => navigate("/onboarding")} className="shrink-0">
            <Plus className="h-3.5 w-3.5" />
            <span className="sm:hidden">New Brand</span>
            <span className="hidden sm:inline">Create Brand Workspace</span>
          </Button>
        )}
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <Button
          size="sm"
          onClick={() => navigate("/studio")}
          className="hidden sm:inline-flex"
        >
          <Sparkles className="h-3.5 w-3.5" />
          New AI Content
        </Button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            aria-label="Workspace notifications"
            className="relative flex h-9 w-9 items-center justify-center rounded-md border border-border bg-surface text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Bell className="h-4 w-4" />
            {alertCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-white tabular-nums">
                {alertCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setNotifOpen(false)}
                aria-hidden="true"
              />
              <div className="fixed inset-x-3 top-[68px] sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-80 rounded-lg border border-border bg-surface p-3 shadow-elevated z-50 space-y-2.5">
              <div className="flex items-center justify-between border-b border-border pb-2">
                <p className="text-xs font-bold uppercase tracking-wider text-foreground">
                  Workspace Alerts
                </p>
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  className="text-[11px] text-muted-foreground hover:text-foreground"
                >
                  Close
                </button>
              </div>

              {pendingCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false);
                    navigate("/approvals");
                  }}
                  className="w-full text-left rounded-md border border-amber-brand/35 bg-amber-brand/10 px-3 py-2 text-xs hover:bg-amber-brand/15"
                >
                  <p className="font-bold text-foreground">
                    {pendingCount} post(s) awaiting approval
                  </p>
                  <p className="text-[11px] text-muted-foreground">Open Approval Center →</p>
                </button>
              )}

              {failedCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false);
                    navigate("/history");
                  }}
                  className="w-full text-left rounded-md border border-danger/35 bg-danger-soft/40 px-3 py-2 text-xs hover:bg-danger-soft/60"
                >
                  <p className="font-bold text-danger">
                    {failedCount} failed publishing job(s)
                  </p>
                  <p className="text-[11px] text-muted-foreground">Inspect logs & retry →</p>
                </button>
              )}

              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {(overviewQuery.data?.recentActivity || []).slice(0, 4).map((act) => (
                  <div key={act._id} className="text-[11px] border-l-2 border-border pl-2 py-0.5">
                    <p className="text-foreground font-medium line-clamp-2">{act.description}</p>
                    <p className="text-[10px] text-muted-foreground tabular-nums">
                      {formatDateTime(act.createdAt, user?.timezone)}
                    </p>
                  </div>
                ))}
                {!overviewQuery.data?.recentActivity?.length && alertCount === 0 && (
                  <p className="text-xs text-muted-foreground py-2 text-center">
                    No workspace alerts yet.
                  </p>
                )}
              </div>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-surface text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        {user && (
          <div className="hidden md:flex items-center gap-2.5 pl-2 border-l border-border">
            <div className="text-right leading-tight">
              <p className="text-xs font-semibold text-foreground">{user.name}</p>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider">
                {user.role} · {user.timezone}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign out"
              title="Sign out"
              className="flex h-9 w-9 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
