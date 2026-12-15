import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Copy, ImagePlus, ShieldCheck, Trash2, Upload } from "lucide-react";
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
import { apiRequest } from "@/lib/api";
import { cn, PLATFORM_CHAR_LIMITS, resolveAssetUrl } from "@/lib/utils";
import type { ContentFormat, FactualClaim, SocialPlatform } from "@/types";

export interface EditablePostDraft {
  title: string;
  platform: SocialPlatform;
  contentFormat: ContentFormat;
  headline: string;
  caption: string;
  hashtags: string[];
  cta: string;
  contentAngle: string;
  summary: string;
  suggestedTime: string;
  aiRationale: string;
  factualClaims: FactualClaim[];
  mediaUrls: string[];
}

interface ContentEditorProps {
  value: EditablePostDraft;
  onChange: (next: EditablePostDraft) => void;
  businessId?: string;
  readOnly?: boolean;
  compact?: boolean;
}

const CLAIM_BADGE_MAP: Record<string, { label: string; className: string }> = {
  verified: {
    label: "Verified",
    className: "bg-success-soft text-success border-success/30",
  },
  needs_review: {
    label: "Needs Review",
    className: "bg-amber-brand/15 text-[#9c6f0d] dark:text-amber-brand border-amber-brand/30",
  },
  unsupported: {
    label: "Unsupported",
    className: "bg-amber-brand/15 text-[#9c6f0d] dark:text-amber-brand border-amber-brand/30",
  },
  high_risk: {
    label: "High Risk",
    className: "bg-danger-soft text-danger border-danger/35",
  },
};

export function ContentEditor({
  value,
  onChange,
  businessId,
  readOnly = false,
  compact = false,
}: ContentEditorProps) {
  const { toast } = useToast();
  const [hashtagText, setHashtagText] = useState(value.hashtags.join(" "));
  const lastEmittedHashtagsRef = useRef(value.hashtags.join(" "));
  const [uploading, setUploading] = useState(false);

  // Sync local hashtag input text only when parent switches variants or resets draft
  useEffect(() => {
    const incoming = value.hashtags.join(" ");
    if (incoming !== lastEmittedHashtagsRef.current) {
      lastEmittedHashtagsRef.current = incoming;
      setHashtagText(incoming);
    }
  }, [value.hashtags]);

  const handleHashtagChange = (raw: string) => {
    setHashtagText(raw);
    const parsed = raw
      .split(/[\s,]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => (t.startsWith("#") ? t : `#${t}`));
    lastEmittedHashtagsRef.current = parsed.join(" ");
    onChange({ ...value, hashtags: parsed });
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      if (businessId) formData.append("businessId", businessId);
      formData.append("file", file);
      const res = await apiRequest<{ url: string }>("/media/upload", {
        method: "POST",
        body: formData,
      });
      onChange({ ...value, mediaUrls: [...value.mediaUrls, res.url] });
      toast({ title: "Media attached", description: file.name, variant: "success" });
    } catch (err) {
      toast({
        title: "Upload failed",
        description: err instanceof Error ? err.message : "Could not upload image",
        variant: "error",
      });
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleCopy = async () => {
    const text = [value.caption, value.cta, value.hashtags.join(" ")]
      .filter(Boolean)
      .join("\n\n");
    await navigator.clipboard.writeText(text);
    toast({ title: "Copied to clipboard", variant: "success" });
  };

  const unverifiedClaims = value.factualClaims.filter(
    (c) =>
      c.source === "unverified" ||
      c.status === "unsupported" ||
      c.status === "high_risk" ||
      c.status === "needs_review" ||
      Boolean(c.warning)
  );

  const charLimit = PLATFORM_CHAR_LIMITS[value.platform];
  const isOverCharLimit =
    !(value.platform === "x" && value.contentFormat === "thread") &&
    value.caption.length > charLimit;

  return (
    <div className="space-y-4">
      <div className={cn("grid grid-cols-1 gap-3", !compact && "md:grid-cols-2")}>
        <div className="space-y-1.5">
          <Label htmlFor="editor-title">Internal Title</Label>
          <Input
            id="editor-title"
            value={value.title}
            disabled={readOnly}
            onChange={(e) => onChange({ ...value, title: e.target.value })}
            placeholder="Campaign post title"
          />
        </div>
        <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 gap-2.5">
          <div className="space-y-1.5">
            <Label>Platform</Label>
            <Select
              value={value.platform}
              disabled={readOnly}
              onValueChange={(v) => onChange({ ...value, platform: v as SocialPlatform })}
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
              value={value.contentFormat}
              disabled={readOnly}
              onValueChange={(v) => onChange({ ...value, contentFormat: v as ContentFormat })}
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
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="editor-headline">Hook / Headline</Label>
        <Input
          id="editor-headline"
          value={value.headline}
          disabled={readOnly}
          onChange={(e) => onChange({ ...value, headline: e.target.value })}
          placeholder="Editorial opening line"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="editor-caption">
            {value.contentFormat === "reel_script"
              ? "Reel Script (Hook / Visuals / VO / CTA)"
              : value.contentFormat === "carousel"
                ? "Carousel Slide Copy"
                : "Caption Copy"}
          </Label>
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "text-[11px] font-mono tabular-nums",
                isOverCharLimit ? "text-danger font-bold" : "text-muted-foreground"
              )}
            >
              {value.caption.length}
              {value.platform === "x" && value.contentFormat === "thread"
                ? " chars (thread)"
                : ` / ${charLimit}`}
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={handleCopy}>
              <Copy className="h-3.5 w-3.5" />
              Copy
            </Button>
          </div>
        </div>
        <Textarea
          id="editor-caption"
          rows={7}
          value={value.caption}
          disabled={readOnly}
          onChange={(e) => onChange({ ...value, caption: e.target.value })}
          placeholder="Write or refine your caption..."
          className="font-sans leading-relaxed"
        />
        {isOverCharLimit && (
          <p className="text-[11px] text-danger font-medium">
            Caption exceeds recommended {value.platform.toUpperCase()} limit ({charLimit} characters).
          </p>
        )}
      </div>

      <div className={cn("grid grid-cols-1 gap-3", !compact && "sm:grid-cols-2")}>
        <div className="space-y-1.5">
          <Label htmlFor="editor-cta">Call to Action (CTA)</Label>
          <Input
            id="editor-cta"
            value={value.cta}
            disabled={readOnly}
            onChange={(e) => onChange({ ...value, cta: e.target.value })}
            placeholder="Invite readers to act"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="editor-hashtags">Hashtags</Label>
          <Input
            id="editor-hashtags"
            value={hashtagText}
            disabled={readOnly}
            onChange={(e) => handleHashtagChange(e.target.value)}
            placeholder="#Brand #Editorial"
          />
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label>Attached Visual Media</Label>
          {!readOnly && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-semibold hover:bg-muted">
              <Upload className="h-3.5 w-3.5 text-accent" />
              {uploading ? "Uploading..." : "Upload Image"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="sr-only"
                onChange={handleUpload}
                disabled={uploading}
              />
            </label>
          )}
        </div>
        {value.mediaUrls.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {value.mediaUrls.map((url, idx) => (
              <div
                key={`${url}-${idx}`}
                className="relative group rounded-md border border-border overflow-hidden aspect-video bg-muted"
              >
                <img
                  src={resolveAssetUrl(url)}
                  alt={`Attachment ${idx + 1}`}
                  className="h-full w-full object-cover"
                />
                {!readOnly && (
                  <button
                    type="button"
                    aria-label="Remove attachment"
                    onClick={() =>
                      onChange({
                        ...value,
                        mediaUrls: value.mediaUrls.filter((_, i) => i !== idx),
                      })
                    }
                    className="absolute top-1 right-1 rounded bg-black/75 p-1 text-white opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-md border border-dashed border-border px-3 py-2.5 text-xs text-muted-foreground">
            <ImagePlus className="h-4 w-4 shrink-0" />
            Optional: upload PNG, JPG, WebP, or GIF media for previews and publishing.
          </div>
        )}
      </div>

      {value.aiRationale && (
        <div className="rounded-md border border-border bg-muted/50 p-3.5 space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            AI Editorial Rationale & Timing
          </p>
          <p className="text-xs text-foreground leading-relaxed">{value.aiRationale}</p>
          {value.suggestedTime && (
            <p className="text-[11px] text-accent font-semibold">
              Suggested cadence: {value.suggestedTime}
            </p>
          )}
        </div>
      )}

      {value.factualClaims.length > 0 && (
        <div
          className={`rounded-md border p-3.5 space-y-2 ${
            unverifiedClaims.length > 0
              ? "border-amber-brand/45 bg-amber-brand/10"
              : "border-success/35 bg-success-soft/40"
          }`}
        >
          <div className="flex items-center gap-2">
            {unverifiedClaims.length > 0 ? (
              <AlertTriangle className="h-4 w-4 text-[#9c6f0d] dark:text-amber-brand shrink-0" />
            ) : (
              <ShieldCheck className="h-4 w-4 text-success shrink-0" />
            )}
            <p className="text-xs font-bold text-foreground">
              {unverifiedClaims.length > 0
                ? `${unverifiedClaims.length} claim(s) flagged for human verification`
                : "Factual claims grounded in your Business Profile"}
            </p>
          </div>
          <ul className="space-y-2">
            {value.factualClaims.map((claim, idx) => {
              const statusKey =
                claim.status ||
                (claim.source === "business_profile"
                  ? "verified"
                  : claim.source === "user_input"
                    ? "needs_review"
                    : "unsupported");
              const badge = CLAIM_BADGE_MAP[statusKey] || CLAIM_BADGE_MAP.needs_review;
              return (
                <li key={idx} className="text-xs text-foreground/90 flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-current shrink-0" />
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span>{claim.claim}</span>
                      <span
                        className={cn(
                          "rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                          badge.className
                        )}
                      >
                        {badge.label}
                      </span>
                    </div>
                    {(claim.warning || claim.explanation) && (
                      <p className="text-[11px] text-[#9c6f0d] dark:text-amber-brand font-medium">
                        {claim.warning || claim.explanation}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
