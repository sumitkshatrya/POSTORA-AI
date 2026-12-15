import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { SocialPlatform } from "@/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDateTime(value?: string | Date | null, timeZone?: string): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      ...(timeZone ? { timeZone } : {}),
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

function getZonedParts(date: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  const hour = map.hour === "24" ? "00" : map.hour || "00";
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(hour),
    minute: Number(map.minute),
    second: Number(map.second || 0),
    dayKey: `${map.year}-${map.month}-${map.day}`,
    inputStr: `${map.year}-${map.month}-${map.day}T${hour}:${map.minute}`,
  };
}

/**
 * Converts a wall-clock `YYYY-MM-DDTHH:mm` string interpreted in the selected IANA `timeZone`
 * into an exact UTC Date.
 */
export function zonedInputToUtcDate(localInput: string, timeZone = "UTC"): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(localInput.trim());
  if (!match) {
    return new Date(localInput);
  }
  const [, y, m, d, hh, mm] = match;
  const targetUtcMs = Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), 0);

  // Two-pass offset refinement accurately handles DST boundaries
  let candidate = new Date(targetUtcMs);
  for (let i = 0; i < 2; i++) {
    try {
      const zoned = getZonedParts(candidate, timeZone);
      const zonedAsUtcMs = Date.UTC(
        zoned.year,
        zoned.month - 1,
        zoned.day,
        zoned.hour,
        zoned.minute,
        zoned.second
      );
      const diff = targetUtcMs - zonedAsUtcMs;
      candidate = new Date(candidate.getTime() + diff);
    } catch {
      return new Date(localInput);
    }
  }
  return candidate;
}

export function dateToZonedInput(value: Date | string, timeZone = "UTC"): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  try {
    return getZonedParts(date, timeZone).inputStr;
  } catch {
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }
}

export function getZonedDayKey(value: Date | string, timeZone = "UTC"): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  try {
    return getZonedParts(date, timeZone).dayKey;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function getZonedTimeLabel(value: Date | string, timeZone = "UTC"): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  } catch {
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
}

export function rescheduleToZonedDay(
  originalDate: Date | string,
  targetDayKey: string,
  timeZone = "UTC"
): Date {
  const date = typeof originalDate === "string" ? new Date(originalDate) : originalDate;
  try {
    const parts = getZonedParts(date, timeZone);
    const hh = String(parts.hour).padStart(2, "0");
    const mm = String(parts.minute).padStart(2, "0");
    return zonedInputToUtcDate(`${targetDayKey}T${hh}:${mm}`, timeZone);
  } catch {
    return zonedInputToUtcDate(`${targetDayKey}T09:00`, "UTC");
  }
}

export const PLATFORM_LABELS: Record<SocialPlatform, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  linkedin: "LinkedIn",
  x: "X",
};

export const PLATFORM_CHAR_LIMITS: Record<SocialPlatform, number> = {
  x: 280,
  instagram: 2200,
  linkedin: 3000,
  facebook: 5000,
};

export const COMMON_TIMEZONES = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

export function resolveAssetUrl(url: string): string {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:")) {
    return url;
  }
  const apiBase = import.meta.env.VITE_API_BASE_URL || "/api/v1";
  if (apiBase.startsWith("http")) {
    const origin = new URL(apiBase).origin;
    return `${origin}${url.startsWith("/") ? url : `/${url}`}`;
  }
  return url;
}
