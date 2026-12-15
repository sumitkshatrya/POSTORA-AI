import { AtSign, Briefcase, Camera, Globe } from "lucide-react";
import { cn, PLATFORM_LABELS } from "@/lib/utils";
import type { SocialPlatform } from "@/types";

const PLATFORM_ICON: Record<SocialPlatform, React.ComponentType<{ className?: string }>> = {
  instagram: Camera,
  facebook: Globe,
  linkedin: Briefcase,
  x: AtSign,
};

export function PlatformBadge({
  platform,
  className,
}: {
  platform: SocialPlatform;
  className?: string;
}) {
  const Icon = PLATFORM_ICON[platform];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-sm border border-border bg-surface px-2 py-0.5 text-[11px] font-semibold text-foreground",
        className
      )}
    >
      <Icon className="h-3 w-3 text-accent" />
      {PLATFORM_LABELS[platform]}
    </span>
  );
}
