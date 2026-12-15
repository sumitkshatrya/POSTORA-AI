import { useEffect, useState } from "react";
import { KeyRound, Save } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { apiRequest, setStoredToken } from "@/lib/api";
import { COMMON_TIMEZONES } from "@/lib/utils";

export function SettingsPage() {
  const { user, refreshSession } = useAuth();
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();

  const [name, setName] = useState(user?.name || "");
  const [timezone, setTimezone] = useState(user?.timezone || "UTC");
  const [emailDigest, setEmailDigest] = useState(user?.preferences?.emailDigest ?? true);
  const [approvalNotifications, setApprovalNotifications] = useState(
    user?.preferences?.approvalNotifications ?? true
  );
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [changingPw, setChangingPw] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setTimezone(user.timezone);
    setEmailDigest(user.preferences?.emailDigest ?? true);
    setApprovalNotifications(user.preferences?.approvalNotifications ?? true);
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest("/auth/me", {
        method: "PATCH",
        body: JSON.stringify({
          name,
          timezone,
          preferences: {
            theme,
            emailDigest,
            approvalNotifications,
          },
        }),
      });
      await refreshSession();
      toast({ title: "Settings updated", variant: "success" });
    } catch (err) {
      toast({
        title: "Save failed",
        description: err instanceof Error ? err.message : "Could not update settings",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangingPw(true);
    try {
      const res = await apiRequest<{ changed: boolean; token?: string }>("/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (res.token) {
        setStoredToken(res.token);
      }
      setCurrentPassword("");
      setNewPassword("");
      toast({ title: "Password changed successfully", variant: "success" });
    } catch (err) {
      toast({
        title: "Password change failed",
        description: err instanceof Error ? err.message : "Could not update password",
        variant: "error",
      });
    } finally {
      setChangingPw(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <PageHeader
        eyebrow="Workspace Preferences"
        title="Settings"
        description="Configure your personal timezone, editorial interface theme, security password, and approval alerts."
      />

      <form
        onSubmit={handleSave}
        className="rounded-lg border border-border bg-surface p-6 shadow-editorial space-y-6"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="set-name">Display Name</Label>
            <Input
              id="set-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label>Default Timezone</Label>
            <Select value={timezone} onValueChange={setTimezone}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {COMMON_TIMEZONES.map((tz) => (
                  <SelectItem key={tz} value={tz}>
                    {tz}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="border-t border-border pt-5 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground">Dark Studio Theme</p>
              <p className="text-xs text-muted-foreground">
                Switch between Warm Off-White (#F7F6F2) and Deep Studio (#111318).
              </p>
            </div>
            <Switch
              className="shrink-0"
              aria-label="Dark Studio Theme"
              checked={theme === "dark"}
              onCheckedChange={(checked) => setTheme(checked ? "dark" : "light")}
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground">
                Approval & Rejection Notifications
              </p>
              <p className="text-xs text-muted-foreground">
                Notify when drafts are submitted or approval is invalidated by edits.
              </p>
            </div>
            <Switch
              className="shrink-0"
              aria-label="Approval & Rejection Notifications"
              checked={approvalNotifications}
              onCheckedChange={setApprovalNotifications}
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground">Weekly Publishing Digest</p>
              <p className="text-xs text-muted-foreground">
                Summary of scheduled and completed jobs across active workspaces.
              </p>
            </div>
            <Switch
              className="shrink-0"
              aria-label="Weekly Publishing Digest"
              checked={emailDigest}
              onCheckedChange={setEmailDigest}
            />
          </div>
        </div>

        <div className="flex justify-end border-t border-border pt-4">
          <Button type="submit" disabled={saving}>
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save Settings"}
          </Button>
        </div>
      </form>

      <form
        onSubmit={handleChangePassword}
        className="rounded-lg border border-border bg-surface p-6 shadow-editorial space-y-4"
      >
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-accent" />
          <h2 className="text-sm font-bold text-foreground">Security & Password</h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="cur-pw">Current Password</Label>
            <Input
              id="cur-pw"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="new-pw">New Password (8+ chars, letter & number)</Label>
            <Input
              id="new-pw"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <Button type="submit" variant="outline" disabled={changingPw}>
            {changingPw ? "Updating..." : "Update Password"}
          </Button>
        </div>
      </form>
    </div>
  );
}
