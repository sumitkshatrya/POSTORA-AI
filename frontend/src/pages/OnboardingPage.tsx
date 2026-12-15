import { useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { PostoraLogo } from "@/components/brand/PostoraLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import type { BusinessProfile } from "@/types";

export function OnboardingPage() {
  const { refreshSession, setActiveBusinessId } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("");
  const [website, setWebsite] = useState("");
  const [description, setDescription] = useState("");
  const [productsText, setProductsText] = useState("");
  const [targetAudience, setTargetAudience] = useState("");
  const [brandVoice, setBrandVoice] = useState("Editorial, clear, and authoritative");
  const [preferredLanguage, setPreferredLanguage] = useState("English");
  const [keywordsText, setKeywordsText] = useState("");
  const [goalsText, setGoalsText] = useState("");

  const splitList = (raw: string) =>
    raw
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);

  const loadSampleTemplate = () => {
    setName("Northbound Coffee Roasters");
    setIndustry("Specialty Coffee & Hospitality");
    setWebsite("https://northboundcoffee.example.com");
    setDescription(
      "Small-batch single-origin coffee roastery sourcing direct-trade beans and compostable brew packs for independent cafes and home brewers."
    );
    setProductsText("Single-Origin Espresso Subscription, Wholesale Cafe Program, Cold Brew Concentrates");
    setTargetAudience("Independent cafe owners, design-focused remote workers, and home espresso brewers");
    setBrandVoice("Warm, tactile, grounded, and transparent about origin");
    setKeywordsText("DirectTrade, SmallBatch, MorningRitual");
    setGoalsText("Educate customers on sourcing\nDrive wholesale cafe inquiries");
    setStepError(null);
  };

  const handleNextStep = () => {
    setStepError(null);
    if (step === 1) {
      if (name.trim().length < 2) {
        setStepError("Business Name must be at least 2 characters.");
        return;
      }
      if (industry.trim().length < 2) {
        setStepError("Industry must be at least 2 characters.");
        return;
      }
      if (description.trim().length < 10) {
        setStepError("Business Description must be at least 10 characters so AI has real context.");
        return;
      }
    }
    if (step === 2 && targetAudience.trim().length < 3) {
      setStepError("Target Audience must be at least 3 characters.");
      return;
    }
    setStep((s) => s + 1);
  };

  const handleFinish = async () => {
    setSubmitting(true);
    try {
      const res = await apiRequest<{ business: BusinessProfile }>("/business", {
        method: "POST",
        body: JSON.stringify({
          name,
          industry,
          website,
          description,
          productsAndServices: splitList(productsText),
          targetAudience,
          brandVoice,
          preferredLanguage,
          brandKeywords: splitList(keywordsText),
          socialGoals: splitList(goalsText),
        }),
      });
      await refreshSession();
      setActiveBusinessId(res.business._id);
      toast({
        title: "Brand Workspace ready",
        description: `${res.business.name} is now your AI grounding context.`,
        variant: "success",
      });
      navigate("/dashboard");
    } catch (err) {
      toast({
        title: "Could not save workspace",
        description: err instanceof Error ? err.message : "Check required fields",
        variant: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <PostoraLogo size="md" />
          <span className="text-xs font-mono font-semibold text-muted-foreground">
            Step {step} of 3
          </span>
        </div>

        <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
          <div
            className="h-full bg-accent transition-all duration-300"
            style={{ width: `${(step / 3) * 100}%` }}
          />
        </div>

        <div className="rounded-lg border border-border bg-surface p-6 sm:p-8 shadow-editorial space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-accent">
                Brand Intelligence Setup
              </p>
              <h1 className="mt-1 font-serif text-3xl text-foreground">
                {step === 1 && "Tell Postora about your business"}
                {step === 2 && "Define products & audience"}
                {step === 3 && "Set brand voice & social goals"}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Every detail stored here serves as trusted grounding context for AI Content Studio.
              </p>
            </div>
            {step === 1 && (
              <Button type="button" variant="outline" size="sm" onClick={loadSampleTemplate}>
                Load Sample Brand
              </Button>
            )}
          </div>

          {stepError && (
            <div
              role="alert"
              className="rounded-md border border-danger/40 bg-danger-soft/50 px-3.5 py-2.5 text-xs font-medium text-danger"
            >
              {stepError}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ob-name">Business Name *</Label>
                  <Input
                    id="ob-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Northbound Coffee Roasters"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ob-industry">Industry *</Label>
                  <Input
                    id="ob-industry"
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    placeholder="e.g., Specialty Coffee & Hospitality"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ob-website">Website (Optional)</Label>
                <Input
                  id="ob-website"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://yourbrand.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ob-desc">Business Description *</Label>
                <Textarea
                  id="ob-desc"
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe what your business does, your craft, and what makes it distinctive..."
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="ob-products">Products & Services (comma or newline separated)</Label>
                <Textarea
                  id="ob-products"
                  rows={3}
                  value={productsText}
                  onChange={(e) => setProductsText(e.target.value)}
                  placeholder="Single-Origin Espresso Subscription, Wholesale Cafe Program, Cold Brew Concentrates"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ob-audience">Target Audience *</Label>
                <Textarea
                  id="ob-audience"
                  rows={3}
                  value={targetAudience}
                  onChange={(e) => setTargetAudience(e.target.value)}
                  placeholder="e.g., Design-focused remote workers, independent cafe owners, and home brewers"
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ob-voice">Brand Voice *</Label>
                  <Input
                    id="ob-voice"
                    value={brandVoice}
                    onChange={(e) => setBrandVoice(e.target.value)}
                    placeholder="Warm, editorial, grounded"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ob-lang">Preferred Language</Label>
                  <Input
                    id="ob-lang"
                    value={preferredLanguage}
                    onChange={(e) => setPreferredLanguage(e.target.value)}
                    placeholder="English"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ob-keywords">Brand Keywords (comma separated)</Label>
                <Input
                  id="ob-keywords"
                  value={keywordsText}
                  onChange={(e) => setKeywordsText(e.target.value)}
                  placeholder="SmallBatch, DirectTrade, MorningRitual"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ob-goals">Social Media Goals (comma or newline separated)</Label>
                <Textarea
                  id="ob-goals"
                  rows={3}
                  value={goalsText}
                  onChange={(e) => setGoalsText(e.target.value)}
                  placeholder="Educate customers on sourcing, Drive wholesale inquiries, Build weekly storytelling"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-border">
            <Button
              type="button"
              variant="outline"
              disabled={step === 1 || submitting}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>

            {step < 3 ? (
              <Button type="button" onClick={handleNextStep}>
                Next step
                <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button
                type="button"
                disabled={submitting || !brandVoice.trim()}
                onClick={handleFinish}
              >
                <CheckCircle2 className="h-4 w-4" />
                {submitting ? "Creating Workspace..." : "Launch Command Center"}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
