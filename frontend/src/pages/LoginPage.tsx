import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Eye, EyeOff, KeyRound, Sparkles } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";
import { PostoraLogo } from "@/components/brand/PostoraLogo";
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
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";

const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

type LoginForm = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  // Forgot/Reset password modal
  const [resetOpen, setResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetRequested, setResetRequested] = useState(false);
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetBusy, setResetBusy] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginForm) => {
    setServerError(null);
    try {
      const loggedUser = await login(values.email, values.password);
      toast({ title: `Welcome back, ${loggedUser.name}`, variant: "success" });
      navigate(loggedUser.onboardingCompleted ? "/dashboard" : "/onboarding");
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Unable to sign in");
    }
  };

  const fillDemo = () => {
    setValue("email", "demo@postora.ai");
    setValue("password", "PostoraDemo2026!");
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetBusy(true);
    try {
      const res = await apiRequest<{ message: string }>("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: resetEmail }),
      });
      setResetRequested(true);
      toast({ title: "Reset request submitted", description: res.message, variant: "info" });
    } catch (err) {
      toast({
        title: "Request failed",
        description: err instanceof Error ? err.message : "Could not process request",
        variant: "error",
      });
    } finally {
      setResetBusy(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetBusy(true);
    try {
      await apiRequest("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token: resetToken, newPassword }),
      });
      toast({ title: "Password updated", description: "You can now sign in.", variant: "success" });
      setResetOpen(false);
      setResetRequested(false);
      setResetToken("");
      setNewPassword("");
    } catch (err) {
      toast({
        title: "Reset failed",
        description: err instanceof Error ? err.message : "Invalid or expired token",
        variant: "error",
      });
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="text-center space-y-3">
          <Link to="/" className="inline-block">
            <PostoraLogo size="lg" />
          </Link>
          <h1 className="font-serif text-3xl text-foreground">Sign in to Command Center</h1>
          <p className="text-sm text-muted-foreground">
            Resume drafting, reviewing, and scheduling across your brand workspaces.
          </p>
        </div>

        <div className="rounded-lg border border-border bg-surface p-6 sm:p-8 shadow-editorial space-y-5">
          {serverError && (
            <div
              role="alert"
              className="rounded-md border border-danger/40 bg-danger-soft/50 px-3.5 py-2.5 text-xs font-medium text-danger"
            >
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="login-email">Work Email</Label>
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                {...register("email")}
              />
              {errors.email && <p className="text-xs text-danger">{errors.email.message}</p>}
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="login-password">Password</Label>
                <button
                  type="button"
                  onClick={() => setResetOpen(true)}
                  className="text-xs font-medium text-accent hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  className="pr-10"
                  {...register("password")}
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && <p className="text-xs text-danger">{errors.password.message}</p>}
            </div>

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? "Signing in..." : "Sign in"}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <div className="border-t border-border pt-4">
            <div className="rounded-md border border-border bg-muted/60 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-accent flex items-center gap-1">
                  <Sparkles className="h-3 w-3" /> Demo Workspace Account
                </span>
                <Button type="button" variant="outline" size="sm" onClick={fillDemo}>
                  Autofill Demo
                </Button>
              </div>
              <p className="text-xs text-muted-foreground font-mono">
                demo@postora.ai / PostoraDemo2026!
              </p>
              <p className="text-[11px] text-muted-foreground">
                Pre-loaded with clearly marked demo brand & sandbox posts.
              </p>
            </div>
          </div>
        </div>

        <p className="text-center text-sm text-muted-foreground">
          New to Postora AI?{" "}
          <Link to="/signup" className="font-semibold text-accent hover:underline">
            Create an account
          </Link>
        </p>
      </div>

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-accent" /> Reset Password
            </DialogTitle>
            <DialogDescription>
              Request a reset token or apply an existing password reset token.
            </DialogDescription>
          </DialogHeader>

          {!resetRequested ? (
            <form onSubmit={handleRequestReset} className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="reset-email">Account Email</Label>
                <Input
                  id="reset-email"
                  type="email"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="you@company.com"
                  required
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setResetRequested(true)}
                  className="text-xs text-accent hover:underline"
                >
                  Already have a reset token?
                </button>
                <Button type="submit" disabled={resetBusy}>
                  {resetBusy ? "Sending..." : "Send Reset Link"}
                </Button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleConfirmReset} className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="reset-token">Reset Token</Label>
                <Input
                  id="reset-token"
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="Paste reset token"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="reset-new-pw">New Password (8+ chars, letter & number)</Label>
                <Input
                  id="reset-new-pw"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="outline" onClick={() => setResetRequested(false)}>
                  Back
                </Button>
                <Button type="submit" disabled={resetBusy}>
                  {resetBusy ? "Updating..." : "Reset Password"}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
