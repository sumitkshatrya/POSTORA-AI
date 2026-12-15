import { useEffect } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  BarChart3,
  BriefcaseBusiness,
  CalendarDays,
  CheckSquare,
  FolderKanban,
  History,
  Images,
  LayoutDashboard,
  Link2,
  LogOut,
  Settings,
  Sparkles,
  UserCircle2,
  X,
} from "lucide-react";
import { PostoraLogo } from "@/components/brand/PostoraLogo";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";

const NAV_GROUPS = [
  {
    label: "Command Center",
    items: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/studio", label: "AI Content Studio", icon: Sparkles },
      { to: "/library", label: "Content Library", icon: FolderKanban },
      { to: "/media", label: "Media Library", icon: Images },
      { to: "/approvals", label: "Approval Center", icon: CheckSquare },
    ],
  },
  {
    label: "Publishing & Insights",
    items: [
      { to: "/calendar", label: "Publishing Calendar", icon: CalendarDays },
      { to: "/history", label: "Publishing History", icon: History },
      { to: "/analytics", label: "Analytics", icon: BarChart3 },
    ],
  },
  {
    label: "Workspace",
    items: [
      { to: "/brand", label: "Brand Workspace", icon: BriefcaseBusiness },
      { to: "/connections", label: "Social Accounts", icon: Link2 },
      { to: "/settings", label: "Settings", icon: Settings },
      { to: "/billing", label: "Profile & Billing", icon: UserCircle2 },
    ],
  },
];

interface AppSidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function AppSidebar({ mobileOpen, onCloseMobile }: AppSidebarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseMobile();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const handleLogout = async () => {
    onCloseMobile();
    await logout();
    navigate("/login");
  };

  const navContent = (
    <div className="flex h-full flex-col bg-surface border-r border-border">
      <div className="flex h-16 items-center justify-between px-5 border-b border-border shrink-0">
        <NavLink to="/dashboard" onClick={onCloseMobile} className="focus-visible:outline-none">
          <PostoraLogo size="md" />
        </NavLink>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav aria-label="Primary Workspace Navigation" className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground mb-2">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      onClick={onCloseMobile}
                      className={({ isActive }) =>
                        cn(
                          "flex items-center gap-2.5 rounded-md px-3 py-2 text-[13.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                          isActive
                            ? "bg-accent-soft text-accent font-semibold"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground"
                        )
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-border p-4 space-y-3 text-[11px] text-muted-foreground">
        {user && (
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-border">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground truncate">{user.name}</p>
              <p className="text-[10px] text-muted-foreground truncate">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              aria-label="Sign out"
              title="Sign out"
              className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-[11px] font-semibold text-foreground hover:bg-muted shrink-0"
            >
              <LogOut className="h-3 w-3" />
              Sign out
            </button>
          </div>
        )}
        <div>
          <p className="font-semibold text-foreground">Postora Creative Studio</p>
          <p className="mt-0.5">Create. Approve. Schedule. Publish.</p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-dvh">{navContent}</aside>
        </div>
      )}
    </>
  );
}
