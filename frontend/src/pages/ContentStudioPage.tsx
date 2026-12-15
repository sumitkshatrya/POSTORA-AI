import { useEffect, useState } from "react";
import {
  AlertTriangle,
  BookmarkPlus,
  Layers,
  RefreshCw,
  Send,
  Sparkles,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ContentEditor, type EditablePostDraft } from "@/components/shared/ContentEditor";
import { EmptyState } from "@/components/shared/EmptyState";
import { PageHeader } from "@/components/shared/PageHeader";
import { PlatformPreview } from "@/components/shared/PlatformPreview";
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
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import type { ContentFormat, GeneratedVariant, Post, SocialPlatform } from "@/types";

const OBJECTIVES = [
  { value: "brand_awareness", label: "Brand Awareness" },
  { value: "engagement", label: "Engagement" },
  { value: "lead_generation", label: "Lead Generation" },
  { value: "product_promotion", label: "Product Promotion" },
  { value: "education", label: "Education" },
  { value: "community_building", label: "Community Building" },
] as const;

const TONES = [
  "professional",
  "friendly",
  "witty",
  "inspirational",
  "luxury",
  "conversational",
  "bold",
  "educational",
] as const;

export function ContentStudioPage() {
  const { activeBusiness, user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  // Brief state
  const [topic, setTopic] = useState("");
  const [objective, setObjective] = useState<string>("brand_awareness");
  const [targetAudience, setTargetAudience] = useState(
    activeBusiness?.targetAudience || ""
  );
  const [tone, setTone] = useState<string>("professional");
  const [platform, setPlatform] = useState<SocialPlatform>("instagram");
  const [contentFormat, setContentFormat] = useState<ContentFormat>("post");
  const [language, setLanguage] = useState(
    activeBusiness?.preferredLanguage || "English"
  );
  const [ctaPreference, setCtaPreference] = useState("");
  const [keywordsText, setKeywordsText] = useState("");

  // Generation state
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [variants, setVariants] = useState<GeneratedVariant[]>([]);
  const [activeVariantIdx, setActiveVariantIdx] = useState(0);
  const [metaInfo, setMetaInfo] = useState<{
    provider: string;
    model: string;
    isFallback: boolean;
    totalTokens?: number;
    promptTokens?: number;
    completionTokens?: number;
    estimatedCostUsd?: number;
    providerError?: string;
  } | null>(null);

  useEffect(() => {
    if (!activeBusiness) return;
    setTargetAudience(activeBusiness.targetAudience || "");
    setLanguage(activeBusiness.preferredLanguage || "English");
  }, [activeBusiness]);

  const [draft, setDraft] = useState<EditablePostDraft>({
    title: "",
    platform: "instagram",
    contentFormat: "post",
    headline: "",
    caption: "",
    hashtags: [],
    cta: "",
    contentAngle: "",
    summary: "",
    suggestedTime: "",
    aiRationale: "",
    factualClaims: [],
    mediaUrls: [],
  });

  if (!activeBusiness) {
    return (
      <EmptyState
        icon={Sparkles}
        title="Select or create a Brand Workspace first"
        description="AI Content Studio uses your Business Profile as trusted context so no facts are invented."
        actionLabel="Set up Brand Workspace"
        onAction={() => navigate("/onboarding")}
      />
    );
  }

  const applyVariantToDraft = (v: GeneratedVariant, targetPlatform: SocialPlatform) => {
    setDraft((prev) => ({
      ...prev,
      title: v.title,
      platform: targetPlatform,
      contentFormat,
      headline: v.headline,
      caption: v.caption,
      hashtags: v.hashtags,
      cta: v.cta,
      contentAngle: v.contentAngle,
      summary: v.summary,
      suggestedTime: v.suggestedTime,
      aiRationale: v.aiRationale,
      factualClaims: v.factualClaims,
    }));
  };

  const runGenerate = async (alternateCount: number) => {
    if (topic.trim().length < 3) {
      toast({
        title: "Enter a content topic",
        description: "Describe what this post should communicate (min 3 characters).",
        variant: "error",
      });
      return;
    }

    setGenerating(true);
    try {
      const keywords = keywordsText
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean);

      const res = await apiRequest<{
        variants: GeneratedVariant[];
        provider: string;
        model: string;
        isFallback: boolean;
        usage?: {
          promptTokens?: number;
          completionTokens?: number;
          totalTokens?: number;
          estimatedCostUsd?: number;
        };
        providerError?: string;
      }>("/content/generate", {
        method: "POST",
        body: JSON.stringify({
          businessId: activeBusiness._id,
          topic,
          objective,
          targetAudience: targetAudience || activeBusiness.targetAudience,
          tone,
          platform,
          contentFormat,
          language,
          ctaPreference: ctaPreference || undefined,
          keywords,
          alternateCount,
        }),
      });

      setVariants(res.variants);
      setActiveVariantIdx(0);
      setMetaInfo({
        provider: res.provider,
        model: res.model,
        isFallback: res.isFallback,
        totalTokens: res.usage?.totalTokens,
        promptTokens: res.usage?.promptTokens,
        completionTokens: res.usage?.completionTokens,
        estimatedCostUsd: res.usage?.estimatedCostUsd,
        providerError: res.providerError,
      });

      if (res.variants[0]) {
        applyVariantToDraft(res.variants[0], platform);
      }

      toast({
        title:
          alternateCount > 1
            ? `Generated ${res.variants.length} alternate angles`
            : "Draft generated in Studio",
        description: res.isFallback
          ? res.providerError
            ? "Upstream AI error — synthesized locally from your verified Business Profile."
            : "Synthesized from your verified Business Profile (no external AI key set)."
          : `Powered by ${res.provider} (${res.model})`,
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Generation failed",
        description: err instanceof Error ? err.message : "Could not generate content",
        variant: "error",
      });
    } finally {
      setGenerating(false);
    }
  };

  const savePost = async (submitForApproval: boolean) => {
    if (!draft.caption.trim()) {
      toast({
        title: "Caption is empty",
        description: "Generate or write a caption before saving.",
        variant: "error",
      });
      return;
    }

    setSaving(true);
    try {
      const created = await apiRequest<{ post: Post }>("/posts", {
        method: "POST",
        body: JSON.stringify({
          businessId: activeBusiness._id,
          title: draft.title || `${topic.slice(0, 60) || "Studio Draft"}`,
          platform: draft.platform,
          contentFormat: draft.contentFormat,
          caption: draft.caption,
          hashtags: draft.hashtags,
          cta: draft.cta,
          headline: draft.headline,
          contentAngle: draft.contentAngle,
          summary: draft.summary,
          suggestedTime: draft.suggestedTime,
          aiRationale: draft.aiRationale,
          factualClaims: draft.factualClaims,
          mediaUrls: draft.mediaUrls,
          timezone: user?.timezone || "UTC",
          generationMeta: metaInfo
            ? {
                provider: metaInfo.provider,
                model: metaInfo.model,
                isFallback: metaInfo.isFallback,
                promptTokens: metaInfo.promptTokens,
                completionTokens: metaInfo.completionTokens,
                totalTokens: metaInfo.totalTokens,
                estimatedCostUsd: metaInfo.estimatedCostUsd,
                providerError: metaInfo.providerError,
                objective,
                tone,
                language,
                topic,
                targetAudience,
              }
            : undefined,
        }),
      });

      if (submitForApproval) {
        await apiRequest(`/posts/${created.post._id}/submit`, {
          method: "POST",
          body: JSON.stringify({ comment: "Submitted directly from AI Content Studio" }),
        });
        toast({
          title: "Saved & submitted for approval",
          description: "Track review status in Approval Center.",
          variant: "success",
        });
        navigate("/approvals");
      } else {
        toast({
          title: "Saved as draft",
          description: "Accessible in your Content Library.",
          variant: "success",
        });
        navigate(`/library?postId=${created.post._id}`);
      }
    } catch (err) {
      toast({
        title: "Save failed",
        description: err instanceof Error ? err.message : "Could not save post",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`AI Content Studio · ${activeBusiness.name}`}
        title="Editorial Brief to Multi-Platform Draft"
        description="Structured generation grounded in your brand facts, paired with claim audits and live platform previews."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={saving || !draft.caption.trim()}
              onClick={() => void savePost(false)}
            >
              <BookmarkPlus className="h-4 w-4" />
              Save Draft
            </Button>
            <Button
              disabled={saving || !draft.caption.trim()}
              onClick={() => void savePost(true)}
            >
              <Send className="h-4 w-4" />
              Save & Submit for Approval
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Brief Builder */}
        <section className="lg:col-span-5 xl:col-span-4 min-w-0 rounded-lg border border-border bg-surface p-4 sm:p-5 shadow-editorial space-y-4 h-fit">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h2 className="text-sm font-bold text-foreground">1. Creative Brief</h2>
            {metaInfo && (
              <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-muted text-muted-foreground">
                {metaInfo.isFallback
                  ? "Grounded Fallback"
                  : `${metaInfo.provider}${metaInfo.totalTokens ? ` · ${metaInfo.totalTokens} tok` : ""}`}
              </span>
            )}
          </div>

          {metaInfo?.providerError && (
            <div className="rounded-md border border-amber-brand/40 bg-amber-brand/10 p-2.5 text-[11px] text-foreground flex items-start gap-2">
              <AlertTriangle className="h-3.5 w-3.5 text-[#9c6f0d] dark:text-amber-brand shrink-0 mt-0.5" />
              <span>
                Upstream AI provider returned an error ({metaInfo.providerError.slice(0, 140)}).
                Showing grounded local synthesis instead.
              </span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="studio-topic">Content Topic *</Label>
            <Textarea
              id="studio-topic"
              rows={3}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g., Introduce our Ceramic Stoneware Refill Vessels and why reducing single-use bathroom plastic matters"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Platform</Label>
              <Select
                value={platform}
                onValueChange={(val) => {
                  const next = val as SocialPlatform;
                  setPlatform(next);
                  setDraft((d) => ({ ...d, platform: next }));
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="instagram">Instagram</SelectItem>
                  <SelectItem value="facebook">Facebook</SelectItem>
                  <SelectItem value="linkedin">LinkedIn</SelectItem>
                  <SelectItem value="x">X</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Format</Label>
              <Select
                value={contentFormat}
                onValueChange={(val) => {
                  const next = val as ContentFormat;
                  setContentFormat(next);
                  setDraft((d) => ({ ...d, contentFormat: next }));
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="post">Single Post</SelectItem>
                  <SelectItem value="carousel">Carousel</SelectItem>
                  <SelectItem value="reel_script">Reel Script</SelectItem>
                  <SelectItem value="thread">Thread</SelectItem>
                  <SelectItem value="article_teaser">Article Teaser</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Objective</Label>
              <Select value={objective} onValueChange={setObjective}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {OBJECTIVES.map((obj) => (
                    <SelectItem key={obj.value} value={obj.value}>
                      {obj.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Tone of Voice</Label>
              <Select value={tone} onValueChange={setTone}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TONES.map((t) => (
                    <SelectItem key={t} value={t} className="capitalize">
                      {t.charAt(0).toUpperCase() + t.slice(1)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="studio-audience">Target Audience</Label>
            <Input
              id="studio-audience"
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value)}
              placeholder={activeBusiness.targetAudience}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="studio-lang">Language</Label>
              <Input
                id="studio-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="studio-keywords">Keywords</Label>
              <Input
                id="studio-keywords"
                value={keywordsText}
                onChange={(e) => setKeywordsText(e.target.value)}
                placeholder="Design, Refill"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="studio-cta">CTA Preference</Label>
            <Input
              id="studio-cta"
              value={ctaPreference}
              onChange={(e) => setCtaPreference(e.target.value)}
              placeholder="e.g., Visit our studio catalog"
            />
          </div>

          <div className="pt-2 space-y-2">
            <Button
              type="button"
              className="w-full"
              disabled={generating}
              onClick={() => void runGenerate(1)}
            >
              {variants.length > 0 ? (
                <RefreshCw className={`h-4 w-4 ${generating ? "animate-spin" : ""}`} />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {generating
                ? "Generating grounded copy..."
                : variants.length > 0
                  ? "Regenerate Draft"
                  : "Generate Draft"}
            </Button>

            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={generating}
              onClick={() => void runGenerate(3)}
            >
              <Layers className="h-4 w-4" />
              Generate 3 Alternate Versions
            </Button>
          </div>
        </section>

        {/* Middle: Editorial Canvas / ContentEditor */}
        <section className="lg:col-span-7 xl:col-span-4 min-w-0 rounded-lg border border-border bg-surface p-4 sm:p-5 shadow-editorial space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <h2 className="text-sm font-bold text-foreground">2. Editorial Canvas</h2>
            {variants.length > 1 && (
              <div className="flex flex-wrap items-center gap-1">
                {variants.map((v, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setActiveVariantIdx(idx);
                      applyVariantToDraft(v, platform);
                    }}
                    className={`rounded px-2 py-0.5 text-xs font-semibold border ${
                      activeVariantIdx === idx
                        ? "border-accent bg-accent-soft text-accent"
                        : "border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    V{idx + 1}
                  </button>
                ))}
              </div>
            )}
          </div>

          <ContentEditor
            value={draft}
            onChange={setDraft}
            businessId={activeBusiness._id}
            compact
          />
        </section>

        {/* Right: Platform-Specific Live Preview */}
        <section className="lg:col-span-12 xl:col-span-4 min-w-0 rounded-lg border border-border bg-surface p-4 sm:p-5 shadow-editorial space-y-4 h-fit xl:sticky xl:top-20">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <h2 className="text-sm font-bold text-foreground">3. Platform Preview</h2>
            <div className="flex gap-1">
              {(["instagram", "facebook", "linkedin", "x"] as SocialPlatform[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, platform: p }))}
                  className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ${
                    draft.platform === p
                      ? "bg-foreground text-background"
                      : "text-muted-foreground hover:bg-muted"
                  }`}
                >
                  {p === "x" ? "X" : p.slice(0, 2)}
                </button>
              ))}
            </div>
          </div>

          <PlatformPreview
            platform={draft.platform}
            brandName={activeBusiness.name}
            brandSubtitle={activeBusiness.industry}
            headline={draft.headline}
            caption={draft.caption}
            hashtags={draft.hashtags}
            cta={draft.cta}
            contentFormat={draft.contentFormat}
            mediaUrls={draft.mediaUrls}
          />
        </section>
      </div>
    </div>
  );
}
