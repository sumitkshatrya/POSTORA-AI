import {
  Bookmark,
  Globe,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  MoreHorizontal,
  Repeat2,
  Send,
  Share2,
  ThumbsUp,
} from "lucide-react";
import { cn, resolveAssetUrl } from "@/lib/utils";
import type { ContentFormat, SocialPlatform } from "@/types";

export interface PlatformPreviewProps {
  platform: SocialPlatform;
  brandName: string;
  brandHandle?: string;
  brandSubtitle?: string;
  headline?: string;
  caption: string;
  hashtags?: string[];
  cta?: string;
  contentFormat?: ContentFormat;
  mediaUrls?: string[];
  className?: string;
}

export function PlatformPreview({
  platform,
  brandName,
  brandHandle,
  brandSubtitle,
  headline,
  caption,
  hashtags = [],
  cta,
  contentFormat = "post",
  mediaUrls = [],
  className,
}: PlatformPreviewProps) {
  const safeHandle =
    brandHandle || `@${brandName.toLowerCase().replace(/[^a-z0-9]/g, "") || "brand"}`;
  const initials = brandName
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("");
  const firstImage = mediaUrls[0] ? resolveAssetUrl(mediaUrls[0]) : null;
  const tagLine = hashtags.filter(Boolean).join(" ");

  if (platform === "instagram") {
    return (
      <div
        className={cn(
          "w-full rounded-lg border border-border bg-surface text-foreground overflow-hidden shadow-editorial max-w-[420px] mx-auto break-words",
          className
        )}
      >
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-border">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-full bg-foreground text-background flex items-center justify-center text-xs font-bold shrink-0">
              {initials || "PA"}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold truncate">{safeHandle.replace(/^@/, "")}</p>
              <p className="text-[10px] text-muted-foreground truncate">
                {contentFormat === "carousel"
                  ? "Carousel Preview"
                  : contentFormat === "reel_script"
                    ? "Reel Cover Preview"
                    : "Feed Preview (Simulation)"}
              </p>
            </div>
          </div>
          <MoreHorizontal className="h-4 w-4 text-muted-foreground" />
        </div>

        <div className="relative aspect-[4/3] bg-muted flex items-center justify-center overflow-hidden border-b border-border">
          {firstImage ? (
            <img
              src={firstImage}
              alt={headline || brandName}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="p-6 text-center max-w-xs">
              <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface text-accent">
                <ImageIcon className="h-4 w-4" />
              </div>
              <p className="font-serif text-lg leading-snug text-foreground">
                {headline || "Visual canvas ready"}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Attach media to preview your Instagram visual asset
              </p>
            </div>
          )}
          {mediaUrls.length > 1 && (
            <span className="absolute top-2.5 right-2.5 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white">
              1 / {mediaUrls.length}
            </span>
          )}
        </div>

        <div className="p-3.5 space-y-2.5">
          <div className="flex items-center justify-between text-foreground">
            <div className="flex items-center gap-3.5">
              <Heart className="h-4 w-4" />
              <MessageCircle className="h-4 w-4" />
              <Send className="h-4 w-4" />
            </div>
            <Bookmark className="h-4 w-4" />
          </div>
          <div className="text-xs leading-relaxed space-y-1.5">
            <p className="whitespace-pre-line">
              <span className="font-bold mr-1.5">{safeHandle.replace(/^@/, "")}</span>
              {caption || "Your Instagram caption will appear here."}
            </p>
            {cta && <p className="font-semibold text-accent">{cta}</p>}
            {tagLine && <p className="text-muted-foreground">{tagLine}</p>}
          </div>
        </div>
      </div>
    );
  }

  if (platform === "linkedin") {
    return (
      <div
        className={cn(
          "w-full rounded-lg border border-border bg-surface text-foreground overflow-hidden shadow-editorial max-w-[460px] mx-auto break-words",
          className
        )}
      >
        <div className="p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="h-10 w-10 rounded-md bg-foreground text-background flex items-center justify-center text-xs font-bold shrink-0">
                {initials || "PA"}
              </div>
              <div>
                <p className="text-sm font-bold leading-tight">{brandName}</p>
                <p className="text-[11px] text-muted-foreground">
                  {brandSubtitle || "Brand Page"} · Preview simulation
                </p>
                <p className="text-[10px] text-muted-foreground flex items-center gap-1 mt-0.5">
                  Just now · <Globe className="h-2.5 w-2.5" />
                </p>
              </div>
            </div>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground border border-border rounded px-1.5 py-0.5">
              {contentFormat.replace("_", " ")}
            </span>
          </div>

          <div className="text-[13px] leading-relaxed whitespace-pre-line text-foreground">
            {caption || "Your LinkedIn editorial post will appear here."}
          </div>

          {cta && (
            <p className="text-xs font-semibold text-accent border-l-2 border-accent pl-2.5">
              {cta}
            </p>
          )}
          {tagLine && <p className="text-xs text-muted-foreground">{tagLine}</p>}
        </div>

        {firstImage ? (
          <div className="border-t border-border bg-muted max-h-60 overflow-hidden">
            <img src={firstImage} alt={headline || brandName} className="w-full h-full object-cover" />
          </div>
        ) : headline ? (
          <div className="border-t border-border bg-muted/60 px-4 py-3">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
              Editorial Headline
            </p>
            <p className="text-xs font-bold text-foreground mt-0.5">{headline}</p>
          </div>
        ) : null}

        <div className="flex items-center justify-around border-t border-border px-3 py-2 text-xs font-medium text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <ThumbsUp className="h-3.5 w-3.5" /> Like
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MessageCircle className="h-3.5 w-3.5" /> Comment
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Repeat2 className="h-3.5 w-3.5" /> Repost
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Send className="h-3.5 w-3.5" /> Send
          </span>
        </div>
      </div>
    );
  }

  if (platform === "x") {
    const charCount = caption.length;
    const isThread = contentFormat === "thread";
    return (
      <div
        className={cn(
          "w-full rounded-lg border border-border bg-surface text-foreground p-4 shadow-editorial max-w-[440px] mx-auto break-words",
          className
        )}
      >
        <div className="flex gap-3">
          <div className="flex flex-col items-center">
            <div className="h-9 w-9 rounded-full bg-foreground text-background flex items-center justify-center text-xs font-bold shrink-0">
              {initials || "PA"}
            </div>
            {isThread && <div className="w-0.5 flex-1 bg-border mt-2" />}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 truncate">
                <span className="text-sm font-bold truncate">{brandName}</span>
                <span className="text-xs text-muted-foreground truncate">{safeHandle}</span>
              </div>
              <span
                className={cn(
                  "text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded border",
                  !isThread && charCount > 280
                    ? "border-danger/40 text-danger bg-danger-soft"
                    : "border-border text-muted-foreground"
                )}
              >
                {charCount} chars
              </span>
            </div>

            <div className="mt-2 text-sm leading-relaxed whitespace-pre-line">
              {caption || "Your X post or thread will appear here."}
            </div>

            {tagLine && <p className="mt-2 text-xs text-accent">{tagLine}</p>}

            {firstImage && (
              <div className="mt-3 overflow-hidden rounded-md border border-border max-h-56">
                <img src={firstImage} alt={headline || brandName} className="w-full object-cover" />
              </div>
            )}

            <div className="mt-3 flex items-center justify-between text-muted-foreground max-w-xs">
              <MessageCircle className="h-3.5 w-3.5" />
              <Repeat2 className="h-3.5 w-3.5" />
              <Heart className="h-3.5 w-3.5" />
              <Share2 className="h-3.5 w-3.5" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Facebook layout
  return (
    <div
      className={cn(
        "w-full rounded-lg border border-border bg-surface text-foreground overflow-hidden shadow-editorial max-w-[450px] mx-auto break-words",
        className
      )}
    >
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-full bg-accent text-white flex items-center justify-center text-xs font-bold">
              {initials || "PA"}
            </div>
            <div>
              <p className="text-sm font-bold leading-tight">{brandName}</p>
              <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                Scheduled Preview · <Globe className="h-2.5 w-2.5" />
              </p>
            </div>
          </div>
          <MoreHorizontal className="h-4 w-4 text-muted-foreground" />
        </div>

        <div className="text-[13.5px] leading-relaxed whitespace-pre-line">
          {caption || "Your Facebook page update will appear here."}
        </div>

        {tagLine && <p className="text-xs font-medium text-accent">{tagLine}</p>}
      </div>

      {firstImage && (
        <div className="border-t border-border bg-muted max-h-60 overflow-hidden">
          <img src={firstImage} alt={headline || brandName} className="w-full object-cover" />
        </div>
      )}

      {(headline || cta) && (
        <div className="border-t border-border bg-muted/50 px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            {headline && <p className="text-xs font-bold truncate">{headline}</p>}
            {cta && <p className="text-[11px] text-muted-foreground truncate">{cta}</p>}
          </div>
          <span className="shrink-0 rounded border border-border bg-surface px-2.5 py-1 text-[11px] font-semibold">
            Learn More
          </span>
        </div>
      )}

      <div className="flex items-center justify-around border-t border-border px-3 py-2 text-xs font-medium text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <ThumbsUp className="h-3.5 w-3.5" /> Like
        </span>
        <span className="inline-flex items-center gap-1.5">
          <MessageCircle className="h-3.5 w-3.5" /> Comment
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Share2 className="h-3.5 w-3.5" /> Share
        </span>
      </div>
    </div>
  );
}
