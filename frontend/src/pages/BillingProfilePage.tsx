import { Check, CreditCard, Info, UserCheck } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/context/AuthContext";
import { formatDateTime } from "@/lib/utils";
import type { SubscriptionPlan } from "@/types";

const PLANS: Array<{
  id: SubscriptionPlan;
  name: string;
  price: string;
  summary: string;
  features: string[];
}> = [
  {
    id: "starter",
    name: "Starter",
    price: "$29/mo",
    summary: "1 Brand Workspace · Core AI Studio",
    features: ["1 Brand Workspace", "4 Social Platforms", "Approval Audit Trail"],
  },
  {
    id: "studio",
    name: "Studio",
    price: "$79/mo",
    summary: "5 Brand Workspaces · BullMQ Automation",
    features: ["Up to 5 Brand Workspaces", "Alternate AI Angles", "Automated Queue & Retries"],
  },
  {
    id: "agency",
    name: "Agency",
    price: "$189/mo",
    summary: "Unlimited Workspaces · Reviewer Governance",
    features: ["Unlimited Workspaces", "Dedicated Reviewer Roles", "Complete Diagnostics"],
  },
];

export function BillingProfilePage() {
  const { user, businesses } = useAuth();
  const { toast } = useToast();

  const handleRequestUpgrade = (planName: string) => {
    toast({
      title: `Stripe Checkout required for ${planName}`,
      description:
        "Self-service plan switching is disabled for security until Stripe Billing webhooks are connected.",
      variant: "info",
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Account & Subscription"
        title="Profile & Billing"
        description="Inspect your account identity, workspace role, and subscription tier."
      />

      <div className="rounded-lg border border-border bg-surface p-4 flex items-start gap-3">
        <Info className="h-4 w-4 text-accent shrink-0 mt-0.5" />
        <p className="text-xs text-muted-foreground leading-relaxed">
          <strong className="text-foreground">Billing Status:</strong> Plan upgrades are gated behind
          verified payment webhooks (Stripe Checkout) and cannot be modified via unverified client requests.
        </p>
      </div>

      <div className="rounded-lg border border-border bg-surface p-4 sm:p-6 shadow-editorial flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0">
          <div className="flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-full bg-foreground text-background text-sm sm:text-base font-bold">
            {user?.name?.slice(0, 2).toUpperCase() || "PA"}
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-foreground truncate">{user?.name}</h2>
            <p className="text-xs sm:text-sm text-muted-foreground truncate">{user?.email}</p>
            <p className="text-xs text-muted-foreground mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <UserCheck className="h-3.5 w-3.5 text-accent shrink-0" />
              <span>
                Role: <strong className="uppercase">{user?.role}</strong>
              </span>
              <span>·</span>
              <span>
                Workspaces: <strong>{businesses.length}</strong>
              </span>
              <span>·</span>
              <span>Member since {formatDateTime(user?.createdAt)}</span>
            </p>
          </div>
        </div>
        <div className="inline-flex self-start sm:self-auto items-center gap-2 rounded-md border border-border bg-muted px-3 py-1.5 text-xs font-bold uppercase shrink-0">
          <CreditCard className="h-3.5 w-3.5 text-accent" />
          Current Plan: {user?.plan || "starter"}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {PLANS.map((plan) => {
          const isCurrent = user?.plan === plan.id;
          return (
            <div
              key={plan.id}
              className={`rounded-lg border p-5 flex flex-col justify-between ${
                isCurrent
                  ? "border-accent bg-surface shadow-elevated"
                  : "border-border bg-surface shadow-editorial"
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-foreground">{plan.name}</h3>
                  <span className="text-lg font-bold tabular-nums text-foreground">
                    {plan.price}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{plan.summary}</p>
                <ul className="mt-4 space-y-2 text-xs">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-success shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <Button
                className="mt-6 w-full"
                variant={isCurrent ? "outline" : "default"}
                disabled={isCurrent}
                onClick={() => handleRequestUpgrade(plan.name)}
              >
                {isCurrent ? "Active Tier" : `Upgrade to ${plan.name}`}
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
