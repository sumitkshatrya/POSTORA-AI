export type UserRole = "owner" | "editor" | "reviewer";
export type SubscriptionPlan = "starter" | "studio" | "agency";
export type SocialPlatform = "instagram" | "facebook" | "linkedin" | "x";
export type ContentFormat = "post" | "carousel" | "reel_script" | "thread" | "article_teaser";

export type PostStatus =
  | "draft"
  | "pending_approval"
  | "approved"
  | "rejected"
  | "scheduled"
  | "queued"
  | "processing"
  | "published"
  | "failed";

export interface User {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  timezone: string;
  avatarUrl?: string;
  plan: SubscriptionPlan;
  onboardingCompleted: boolean;
  preferences: {
    theme: "light" | "dark" | "system";
    emailDigest: boolean;
    approvalNotifications: boolean;
  };
  createdAt: string;
}

export interface BrandFact {
  statement: string;
  category: string;
  sourceUrl?: string;
  verified: boolean;
}

export interface BusinessProfile {
  _id: string;
  ownerId: string;
  name: string;
  description: string;
  industry: string;
  website?: string;
  productsAndServices: string[];
  brandFacts?: BrandFact[];
  restrictedClaims?: string[];
  targetAudience: string;
  brandVoice: string;
  preferredLanguage: string;
  brandKeywords: string[];
  socialGoals: string[];
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SocialAccount {
  _id: string;
  ownerId: string;
  businessId: string;
  platform: SocialPlatform;
  accountName: string;
  handle: string;
  externalAccountId: string;
  connectionMode: "oauth" | "mock_sandbox";
  status: "connected" | "disconnected" | "expired";
  metadata?: {
    pageCategory?: string;
    followersCount?: number;
  };
  createdAt: string;
}

export type ClaimStatus = "verified" | "unsupported" | "needs_review" | "high_risk";

export interface FactualClaim {
  claim: string;
  source: "business_profile" | "user_input" | "unverified";
  status?: ClaimStatus;
  warning?: string;
  explanation?: string;
}

export interface MediaAsset {
  _id: string;
  businessId?: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  url: string;
  createdAt: string;
}

export interface Post {
  _id: string;
  ownerId: string;
  businessId: string;
  title: string;
  platform: SocialPlatform;
  contentFormat: ContentFormat;
  status: PostStatus;
  caption: string;
  hashtags: string[];
  cta: string;
  headline: string;
  contentAngle: string;
  summary: string;
  suggestedTime: string;
  aiRationale: string;
  factualClaims: FactualClaim[];
  mediaUrls: string[];
  generationMeta?: {
    provider?: string;
    model?: string;
    objective?: string;
    tone?: string;
    language?: string;
    topic?: string;
    targetAudience?: string;
    generatedAt?: string;
    isFallback?: boolean;
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
    estimatedCostUsd?: number;
    providerError?: string;
  };
  currentVersion: number;
  approvalState?: {
    lastApprovedAt?: string;
    lastApprovedBy?: string;
    lastApprovedVersion?: number;
    rejectionReason?: string;
    submittedAt?: string;
  };
  scheduledAt?: string;
  timezone: string;
  publishedAt?: string;
  externalPostId?: string;
  externalPostUrl?: string;
  lastError?: string;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PostVersion {
  _id: string;
  postId: string;
  versionNumber: number;
  caption: string;
  hashtags: string[];
  cta: string;
  headline: string;
  mediaUrls: string[];
  changeNote?: string;
  createdAt: string;
}

export interface ApprovalHistoryItem {
  _id: string;
  postId: string;
  actorName: string;
  action: "submitted" | "approved" | "rejected" | "changes_requested" | "invalidated_by_edit";
  fromStatus: PostStatus;
  toStatus: PostStatus;
  comment?: string;
  postVersion: number;
  createdAt: string;
}

export interface JobEvent {
  timestamp: string;
  level: "info" | "warn" | "error";
  event: string;
  detail?: string;
}

export interface PublishingJob {
  _id: string;
  postId:
    | string
    | {
        _id: string;
        title: string;
        caption: string;
        headline: string;
        platform: SocialPlatform;
        status: PostStatus;
        mediaUrls: string[];
        externalPostId?: string;
      };
  postTitleSnapshot?: string;
  businessId: string;
  platform: SocialPlatform;
  idempotencyKey: string;
  bullJobId?: string;
  status: "scheduled" | "queued" | "processing" | "published" | "failed" | "cancelled";
  scheduledFor: string;
  attempts: number;
  maxAttempts: number;
  startedAt?: string;
  completedAt?: string;
  providerMode: "live_meta" | "mock_sandbox";
  providerResponse?: Record<string, unknown>;
  errorMessage?: string;
  eventLog: JobEvent[];
  createdAt: string;
}

export interface ActivityLogItem {
  _id: string;
  entityType: string;
  action: string;
  description: string;
  createdAt: string;
}

export interface AnalyticsOverview {
  totals: {
    totalPosts: number;
    drafts: number;
    pendingApproval: number;
    approved: number;
    rejected: number;
    scheduledPosts: number;
    publishedPosts: number;
    failedPosts: number;
    approvalRate: number | null;
    approvalDecisionsCount: number;
  };
  byStatus: Record<string, number>;
  platformDistribution: Array<{ platform: SocialPlatform; count: number }>;
  activityOverTime: Array<{ date: string; created: number; published: number; scheduled: number }>;
  upcomingPosts: Array<{
    _id: string;
    title: string;
    platform: SocialPlatform;
    status: PostStatus;
    scheduledAt: string;
    timezone: string;
    headline: string;
  }>;
  recentActivity: ActivityLogItem[];
  recentPublished: Array<{
    _id: string;
    platform: SocialPlatform;
    providerMode: "live_meta" | "mock_sandbox";
    externalPostId: string;
    publishedAt: string;
    snapshotCaption: string;
    metrics?: {
      source: "platform_api" | "demo_sample";
      impressions?: number;
      likes?: number;
      comments?: number;
      shares?: number;
    };
  }>;
}

export interface GeneratedVariant {
  title: string;
  caption: string;
  hashtags: string[];
  cta: string;
  headline: string;
  contentAngle: string;
  summary: string;
  suggestedTime: string;
  aiRationale: string;
  factualClaims: FactualClaim[];
}
