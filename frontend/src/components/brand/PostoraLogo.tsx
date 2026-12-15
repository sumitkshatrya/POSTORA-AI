import { cn } from "@/lib/utils";

interface PostoraLogoProps {
  className?: string;
  showWordmark?: boolean;
  size?: "sm" | "md" | "lg";
}

export function PostoraLogo({
  className,
  showWordmark = true,
  size = "md",
}: PostoraLogoProps) {
  const iconDim = size === "sm" ? 26 : size === "lg" ? 38 : 30;
  const textSize =
    size === "sm" ? "text-base" : size === "lg" ? "text-2xl" : "text-lg";

  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        width={iconDim}
        height={iconDim}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="36"
          height="36"
          rx="8"
          className="fill-foreground"
        />
        <path
          d="M8 12.5C8 11.1193 9.11929 10 10.5 10H19.5C20.8807 10 22 11.1193 22 12.5C22 13.8807 20.8807 15 19.5 15H10.5C9.11929 15 8 13.8807 8 12.5Z"
          className="fill-background"
        />
        <path
          d="M8 19.5C8 18.1193 9.11929 17 10.5 17H24.5C25.8807 17 27 18.1193 27 19.5C27 20.8807 25.8807 22 24.5 22H10.5C9.11929 22 8 20.8807 8 19.5Z"
          fill="#FF6542"
        />
        <path
          d="M8 26C8 24.8954 8.89543 24 10 24H16C17.1046 24 18 24.8954 18 26C18 27.1046 17.1046 28 16 28H10C8.89543 28 8 27.1046 8 26Z"
          fill="#F4B942"
        />
        <circle cx="26" cy="12.5" r="2.75" fill="#FF6542" />
      </svg>
      {showWordmark && (
        <span className={cn("font-extrabold tracking-tight text-foreground", textSize)}>
          Postora<span className="text-accent font-semibold ml-1">AI</span>
        </span>
      )}
    </span>
  );
}
