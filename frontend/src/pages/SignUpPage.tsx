import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { z } from "zod";
import { PostoraLogo } from "@/components/brand/PostoraLogo";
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
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/context/AuthContext";
import { COMMON_TIMEZONES } from "@/lib/utils";

const signUpSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Enter a valid email address"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Za-z]/, "Include at least one letter")
    .regex(/\d/, "Include at least one number"),
  timezone: z.string().min(1),
});

type SignUpForm = z.infer<typeof signUpSchema>;

export function SignUpPage() {
  const { register: registerUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const selectedPlan = searchParams.get("plan");
  const detectedTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const defaultTz = COMMON_TIMEZONES.includes(detectedTz) ? detectedTz : "UTC";

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<SignUpForm>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { timezone: defaultTz },
  });

  const passwordValue = watch("password") || "";
  const passwordStrength =
    (passwordValue.length >= 8 ? 1 : 0) +
    (/[A-Za-z]/.test(passwordValue) ? 1 : 0) +
    (/\d/.test(passwordValue) ? 1 : 0) +
    (/[^A-Za-z0-9]/.test(passwordValue) ? 1 : 0);

  const onSubmit = async (values: SignUpForm) => {
    setServerError(null);
    try {
      await registerUser(values);
      toast({
        title: "Account created",
        description: "Next, let's set up your Brand Workspace.",
        variant: "success",
      });
      navigate("/onboarding");
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Registration failed");
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="text-center space-y-3">
          <Link to="/" className="inline-block">
            <PostoraLogo size="lg" />
          </Link>
          <h1 className="font-serif text-3xl text-foreground">Create your studio account</h1>
          <p className="text-sm text-muted-foreground">
            {selectedPlan
              ? `Selected tier interest: ${selectedPlan.toUpperCase()} · Configure your brand workspace next.`
              : "Configure your first brand workspace in under two minutes."}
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
              <Label htmlFor="signup-name">Full Name</Label>
              <Input id="signup-name" placeholder="Jordan Avery" {...register("name")} />
              {errors.name && <p className="text-xs text-danger">{errors.name.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="signup-email">Work Email</Label>
              <Input
                id="signup-email"
                type="email"
                placeholder="jordan@studio.com"
                {...register("email")}
              />
              {errors.email && <p className="text-xs text-danger">{errors.email.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="signup-password">Password</Label>
              <div className="relative">
                <Input
                  id="signup-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Min 8 chars with letters & numbers"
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
              {passwordValue.length > 0 && (
                <div className="flex items-center gap-1.5 pt-0.5">
                  {[1, 2, 3, 4].map((lvl) => (
                    <span
                      key={lvl}
                      className={`h-1 flex-1 rounded-full ${
                        passwordStrength >= lvl
                          ? passwordStrength >= 3
                            ? "bg-success"
                            : "bg-amber-brand"
                          : "bg-muted"
                      }`}
                    />
                  ))}
                  <span className="text-[10px] font-mono text-muted-foreground ml-1">
                    {passwordStrength >= 4
                      ? "Strong"
                      : passwordStrength >= 3
                        ? "Good"
                        : "Weak"}
                  </span>
                </div>
              )}
              {errors.password && <p className="text-xs text-danger">{errors.password.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label>Publishing Timezone</Label>
              <Select value={watch("timezone")} onValueChange={(val) => setValue("timezone", val)}>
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

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? "Creating account..." : "Continue to Brand Setup"}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>
        </div>

        <p className="text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link to="/login" className="font-semibold text-accent hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
