import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { ApprovalPanel } from "@/components/shared/ApprovalPanel";
import { ContentEditor, type EditablePostDraft } from "@/components/shared/ContentEditor";
import { PlatformPreview } from "@/components/shared/PlatformPreview";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { ToastProvider } from "@/components/ui/toast";
import { ThemeProvider } from "@/context/ThemeContext";
import { dateToZonedInput, getZonedDayKey, zonedInputToUtcDate } from "@/lib/utils";
import { LandingPage } from "@/pages/LandingPage";
import type { Post } from "@/types";

const samplePost: Post = {
  _id: "post1",
  ownerId: "u1",
  businessId: "b1",
  title: "Stoneware Launch",
  platform: "instagram",
  contentFormat: "post",
  status: "pending_approval",
  caption: "Hand-thrown stoneware vessels crafted in small batches.",
  hashtags: ["#Craft"],
  cta: "Explore collection",
  headline: "Tactile stoneware",
  contentAngle: "Craft story",
  summary: "Summary",
  suggestedTime: "Tue 09:30",
  aiRationale: "Visual fit",
  factualClaims: [],
  mediaUrls: [],
  currentVersion: 1,
  timezone: "UTC",
  isDemo: false,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

describe("Postora UI Components & Utilities", () => {
  it("renders LandingPage headline and navigation CTAs", () => {
    render(
      <ThemeProvider>
        <MemoryRouter>
          <LandingPage />
        </MemoryRouter>
      </ThemeProvider>
    );

    expect(
      screen.getByText("Your ideas deserve a better publishing system.")
    ).toBeInTheDocument();
    expect(screen.getAllByText("Start creating").length).toBeGreaterThanOrEqual(1);
  });

  it("renders distinct PlatformPreview layouts across platforms", () => {
    const { rerender } = render(
      <PlatformPreview
        platform="instagram"
        brandName="Vespera Atelier"
        caption="Warm stoneware on display."
        hashtags={["#Design"]}
      />
    );
    expect(screen.getByText(/Feed Preview/i)).toBeInTheDocument();

    rerender(
      <PlatformPreview
        platform="x"
        brandName="Vespera Atelier"
        caption="Short punchy dispatch."
        contentFormat="post"
      />
    );
    expect(screen.getByText(/22 chars/i)).toBeInTheDocument();
  });

  it("renders StatusBadge and hides approve/reject buttons for editor role", () => {
    render(
      <>
        <StatusBadge status="pending_approval" />
        <ApprovalPanel
          post={samplePost}
          history={[]}
          userRole="editor"
          onSubmitForApproval={vi.fn()}
          onApprove={vi.fn()}
          onReject={vi.fn()}
        />
      </>
    );

    expect(screen.getAllByText("Pending Approval").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /Approve/i })).not.toBeInTheDocument();
  });

  it("syncs ContentEditor hashtags on variant switch and displays claim badges", () => {
    const draft1: EditablePostDraft = {
      title: "V1",
      platform: "x",
      contentFormat: "post",
      headline: "Hook 1",
      caption: "A".repeat(290),
      hashtags: ["#Alpha"],
      cta: "Learn more",
      contentAngle: "Angle 1",
      summary: "Summary",
      suggestedTime: "Morning",
      aiRationale: "Rationale",
      factualClaims: [
        { claim: "Verified brand fact", source: "business_profile", status: "verified" },
        { claim: "Risky 50% off", source: "unverified", status: "high_risk", warning: "Unverified" },
      ],
      mediaUrls: [],
    };

    const { rerender } = render(
      <ToastProvider>
        <ContentEditor value={draft1} onChange={vi.fn()} />
      </ToastProvider>
    );

    expect((screen.getByLabelText("Hashtags") as HTMLInputElement).value).toBe("#Alpha");
    expect(screen.getByText(/exceeds recommended X limit/i)).toBeInTheDocument();
    expect(screen.getByText("Verified")).toBeInTheDocument();
    expect(screen.getByText("High Risk")).toBeInTheDocument();

    const draft2: EditablePostDraft = {
      ...draft1,
      title: "V2",
      hashtags: ["#Beta", "#Gamma"],
    };
    rerender(
      <ToastProvider>
        <ContentEditor value={draft2} onChange={vi.fn()} />
      </ToastProvider>
    );
    expect((screen.getByLabelText("Hashtags") as HTMLInputElement).value).toBe("#Beta #Gamma");
  });

  it("converts wall-clock date/time inputs accurately across IANA timezones", () => {
    // 2026-06-15 09:30 in America/New_York (EDT = UTC-4) -> 13:30 UTC
    const nyUtc = zonedInputToUtcDate("2026-06-15T09:30", "America/New_York");
    expect(nyUtc.toISOString()).toBe("2026-06-15T13:30:00.000Z");
    expect(dateToZonedInput(nyUtc, "America/New_York")).toBe("2026-06-15T09:30");

    // 2026-06-15T20:00Z is 2026-06-16 in Asia/Tokyo (UTC+9)
    expect(getZonedDayKey("2026-06-15T20:00:00.000Z", "Asia/Tokyo")).toBe("2026-06-16");
  });
});
