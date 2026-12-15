import bcrypt from "bcryptjs";
import { Types } from "mongoose";
import { connectDatabase, disconnectDatabase } from "../config/database.js";
import { logger } from "../config/logger.js";
import {
  ActivityLog,
  ApprovalHistory,
  BusinessProfile,
  Post,
  PostVersion,
  PublishedPost,
  PublishingJob,
  SocialAccount,
  User,
} from "../models/index.js";

export const DEMO_CREDENTIALS = {
  email: "demo@postora.ai",
  password: "PostoraDemo2026!",
};

export async function ensureDemoWorkspace(): Promise<void> {
  const existing = await User.findOne({ email: DEMO_CREDENTIALS.email });
  if (existing) {
    logger.info("Demo account already exists; skipping seed");
    return;
  }

  const passwordHash = await bcrypt.hash(DEMO_CREDENTIALS.password, 12);
  const user = await User.create({
    name: "Elena Vance",
    email: DEMO_CREDENTIALS.email,
    passwordHash,
    role: "owner",
    timezone: "America/New_York",
    plan: "studio",
    onboardingCompleted: true,
    preferences: {
      theme: "light",
      emailDigest: true,
      approvalNotifications: true,
    },
  });

  const business = await BusinessProfile.create({
    ownerId: user._id,
    name: "Vespera Atelier (Demo Brand)",
    description:
      "Architectural botanical skincare and refillable apothecary objects crafted in small batches in Brooklyn.",
    industry: "Clean Beauty & Botanical Design",
    website: "https://vespera-atelier.example.com",
    productsAndServices: [
      "Refillable Cedar & Neroli Hand Cleanser",
      "Cold-Pressed Sea Buckthorn Barrier Balm",
      "Ceramic Stoneware Refill Vessels",
    ],
    brandFacts: [
      {
        statement: "All Vespera Atelier cleansers and balms are formulated in small batches in Brooklyn.",
        category: "manufacturing",
        verified: true,
      },
      {
        statement: "Ceramic Stoneware Refill Vessels are designed to pair with our 500ml Refillable Hand Cleanser.",
        category: "product",
        verified: true,
      },
    ],
    restrictedClaims: ["clinically proven", "100% cure", "guaranteed overnight results"],
    targetAudience: "Design-conscious homeowners, boutique hospitality buyers, and minimalist skincare enthusiasts",
    brandVoice: "Editorial, calm, tactile, architectural, and transparent about ingredients",
    preferredLanguage: "English",
    brandKeywords: ["BotanicalDesign", "RefillableRitual", "SmallBatch", "TactileCare"],
    socialGoals: [
      "Educate audience on refillable ceramic packaging",
      "Drive boutique stockist inquiries",
      "Build weekly editorial storytelling cadence",
    ],
    isDemo: true,
  });

  const [igAccount, fbAccount, liAccount] = await SocialAccount.create([
    {
      ownerId: user._id,
      businessId: business._id,
      platform: "instagram",
      accountName: "Vespera Atelier Official (Sandbox)",
      handle: "@vespera.atelier",
      externalAccountId: "sandbox_ig_vespera_01",
      connectionMode: "mock_sandbox",
      status: "connected",
      metadata: { pageCategory: "Beauty & Design" },
    },
    {
      ownerId: user._id,
      businessId: business._id,
      platform: "facebook",
      accountName: "Vespera Atelier Studio (Sandbox)",
      handle: "@VesperaAtelierStudio",
      externalAccountId: "sandbox_fb_vespera_01",
      connectionMode: "mock_sandbox",
      status: "connected",
      metadata: { pageCategory: "Home & Skincare" },
    },
    {
      ownerId: user._id,
      businessId: business._id,
      platform: "linkedin",
      accountName: "Vespera Atelier Hospitality (Sandbox)",
      handle: "@vespera-atelier",
      externalAccountId: "sandbox_li_vespera_01",
      connectionMode: "mock_sandbox",
      status: "connected",
      metadata: { pageCategory: "Consumer Goods" },
    },
  ]);

  const now = new Date();
  const inTwoDays = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
  const inFourDays = new Date(now.getTime() + 4 * 24 * 60 * 60 * 1000);
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);

  const publishedPost = await Post.create({
    ownerId: user._id,
    businessId: business._id,
    title: "Ceramic Refill Vessels — Material Story",
    platform: "instagram",
    contentFormat: "carousel",
    status: "published",
    headline: "Why stoneware belongs on the sink counter.",
    caption:
      "Why stoneware belongs on the sink counter.\n\nOur Ceramic Stoneware Refill Vessels are fired to pair with our Refillable Cedar & Neroli Hand Cleanser — keeping plastic out of daily rituals without sacrificing tactile warmth.\n\nExplore the refill system via our studio site.",
    hashtags: ["#BotanicalDesign", "#RefillableRitual", "#TactileCare", "#SmallBatch"],
    cta: "Explore the ceramic refill system at vespera-atelier.example.com",
    contentAngle: "Craft & sustainability narrative",
    summary: "Carousel introduction to Vespera's refillable stoneware vessels.",
    suggestedTime: "Tuesday 09:30 AM",
    aiRationale: "Visual carousel pacing highlights material texture and refill workflow.",
    factualClaims: [
      {
        claim: "Ceramic Stoneware Refill Vessels pair with Refillable Cedar & Neroli Hand Cleanser.",
        source: "business_profile",
      },
    ],
    currentVersion: 1,
    approvalState: {
      lastApprovedAt: twoDaysAgo,
      lastApprovedBy: user._id,
      lastApprovedVersion: 1,
      submittedAt: twoDaysAgo,
    },
    scheduledAt: yesterday,
    publishedAt: yesterday,
    externalPostId: "mock_ig_demo_90421",
    timezone: "America/New_York",
    isDemo: true,
  });

  const scheduledPost = await Post.create({
    ownerId: user._id,
    businessId: business._id,
    title: "Hospitality Amenity Program Overview",
    platform: "linkedin",
    contentFormat: "post",
    status: "scheduled",
    headline: "Designing tactile bath rituals for boutique hotels.",
    caption:
      "Designing tactile bath rituals for boutique hotels.\n\nGuest experience lives in the quiet details. Vespera Atelier partners with boutique hospitality buyers to bring small-batch botanical cleansers and refillable stoneware vessels into guest suites.\n\nConnect with our studio team to request a stockist brief.",
    hashtags: ["#HospitalityDesign", "#BotanicalDesign", "#RefillableRitual"],
    cta: "Request a boutique hospitality sample brief at vespera-atelier.example.com",
    contentAngle: "B2B hospitality positioning",
    summary: "LinkedIn editorial note for boutique hotel procurement leads.",
    suggestedTime: "Thursday 10:00 AM",
    aiRationale: "Structured B2B narrative anchored to verified product lines.",
    factualClaims: [
      {
        claim: "Small-batch botanical cleansers and refillable stoneware vessels.",
        source: "business_profile",
      },
    ],
    currentVersion: 1,
    approvalState: {
      lastApprovedAt: now,
      lastApprovedBy: user._id,
      lastApprovedVersion: 1,
      submittedAt: now,
    },
    scheduledAt: inTwoDays,
    timezone: "America/New_York",
    isDemo: true,
  });

  const pendingPost = await Post.create({
    ownerId: user._id,
    businessId: business._id,
    title: "Sea Buckthorn Barrier Balm — Autumn Edit",
    platform: "facebook",
    contentFormat: "post",
    status: "pending_approval",
    headline: "Cold-pressed care for shifting weather.",
    caption:
      "Cold-pressed care for shifting weather.\n\nOur Cold-Pressed Sea Buckthorn Barrier Balm is formulated in Brooklyn for dry studio hands and wind-chapped skin. Simple botanicals, zero filler.\n\nHow does your evening skin ritual change with cooler air?",
    hashtags: ["#SmallBatch", "#TactileCare"],
    cta: "Discover the Barrier Balm at vespera-atelier.example.com",
    contentAngle: "Seasonal routine conversation",
    summary: "Community question highlighting Cold-Pressed Sea Buckthorn Barrier Balm.",
    suggestedTime: "Wednesday 01:00 PM",
    aiRationale: "Warm conversational close invites community replies on Facebook.",
    factualClaims: [
      {
        claim: "Crafted in small batches in Brooklyn.",
        source: "business_profile",
      },
      {
        claim: "Zero filler formulation claim — verify exact ingredient phrasing before approval.",
        source: "unverified",
        warning: "Ensure 'zero filler' matches published ingredient deck.",
      },
    ],
    currentVersion: 1,
    approvalState: {
      submittedAt: now,
    },
    timezone: "America/New_York",
    isDemo: true,
  });

  const approvedPost = await Post.create({
    ownerId: user._id,
    businessId: business._id,
    title: "Minimalist Ritual Thread",
    platform: "x",
    contentFormat: "thread",
    status: "approved",
    headline: "Three principles behind our refillable objects.",
    caption:
      "1/ Three principles behind Vespera Atelier objects:\n\n2/ Keep daily formulas simple: Cedar & Neroli, Sea Buckthorn.\n\n3/ Build vessels meant to stay on the counter, not enter recycling every month.",
    hashtags: ["#BotanicalDesign", "#RefillableRitual"],
    cta: "See the collection: vespera-atelier.example.com",
    contentAngle: "Founder manifesto thread",
    summary: "Concise 3-part brand manifesto thread for X.",
    suggestedTime: "Friday 09:00 AM",
    aiRationale: "Tight 3-tweet cadence tailored for X readability.",
    factualClaims: [
      {
        claim: "Refillable Cedar & Neroli and Sea Buckthorn product lines.",
        source: "business_profile",
      },
    ],
    currentVersion: 1,
    approvalState: {
      lastApprovedAt: now,
      lastApprovedBy: user._id,
      lastApprovedVersion: 1,
      submittedAt: now,
    },
    timezone: "America/New_York",
    isDemo: true,
  });

  const failedPost = await Post.create({
    ownerId: user._id,
    businessId: business._id,
    title: "Studio Open House Dispatch",
    platform: "instagram",
    contentFormat: "post",
    status: "failed",
    headline: "Inside our Brooklyn blending room.",
    caption:
      "Inside our Brooklyn blending room.\n\nA quiet look at how our small-batch botanical formulations move from glass vessels to stoneware bottles.",
    hashtags: ["#SmallBatch", "#TactileCare"],
    cta: "Follow along for studio open hours.",
    contentAngle: "Behind the scenes",
    summary: "Studio glimpse post demonstrating retryable failure state.",
    suggestedTime: "Monday 11:30 AM",
    aiRationale: "Authentic studio process note.",
    factualClaims: [
      {
        claim: "Crafted in small batches in Brooklyn.",
        source: "business_profile",
      },
    ],
    currentVersion: 1,
    approvalState: {
      lastApprovedAt: twoDaysAgo,
      lastApprovedBy: user._id,
      lastApprovedVersion: 1,
      submittedAt: twoDaysAgo,
    },
    scheduledAt: twoDaysAgo,
    lastError: "Simulated Instagram sandbox publishing failure (demo retry state)",
    timezone: "America/New_York",
    isDemo: true,
  });

  const draftPost = await Post.create({
    ownerId: user._id,
    businessId: business._id,
    title: "Cedar & Neroli Fragrance Notes",
    platform: "instagram",
    contentFormat: "post",
    status: "draft",
    headline: "Notes of cedarwood, bitter orange blossom, and warm stone.",
    caption:
      "Notes of cedarwood, bitter orange blossom, and warm stone.\n\nDesigned to linger softly without overpowering a quiet morning routine.",
    hashtags: ["#RefillableRitual", "#BotanicalDesign"],
    cta: "Read our botanical notes at vespera-atelier.example.com",
    contentAngle: "Sensory storytelling",
    summary: "Draft exploring scent profile of Cedar & Neroli Hand Cleanser.",
    suggestedTime: "Saturday 10:15 AM",
    aiRationale: "Sensory language fits Instagram editorial cadence.",
    factualClaims: [
      {
        claim: "Refillable Cedar & Neroli Hand Cleanser.",
        source: "business_profile",
      },
    ],
    currentVersion: 1,
    timezone: "America/New_York",
    isDemo: true,
  });

  await PostVersion.insertMany(
    [publishedPost, scheduledPost, pendingPost, approvedPost, failedPost, draftPost].map((p) => ({
      postId: p._id,
      businessId: business._id,
      editorId: user._id,
      versionNumber: 1,
      contentFormat: p.contentFormat,
      caption: p.caption,
      hashtags: p.hashtags,
      cta: p.cta,
      headline: p.headline,
      mediaUrls: p.mediaUrls,
      changeNote: "Demo seed initial version",
    }))
  );

  await ApprovalHistory.create([
    {
      ownerId: user._id,
      postId: publishedPost._id,
      businessId: business._id,
      actorId: user._id,
      actorName: user.name,
      action: "approved",
      fromStatus: "pending_approval",
      toStatus: "approved",
      comment: "Approved for IG carousel slot.",
      postVersion: 1,
    },
    {
      ownerId: user._id,
      postId: scheduledPost._id,
      businessId: business._id,
      actorId: user._id,
      actorName: user.name,
      action: "approved",
      fromStatus: "pending_approval",
      toStatus: "approved",
      comment: "Ready for Thursday LinkedIn window.",
      postVersion: 1,
    },
    {
      ownerId: user._id,
      postId: pendingPost._id,
      businessId: business._id,
      actorId: user._id,
      actorName: user.name,
      action: "submitted",
      fromStatus: "draft",
      toStatus: "pending_approval",
      comment: "Please verify 'zero filler' phrasing before scheduling.",
      postVersion: 1,
    },
  ]);

  const pubJobSuccess = await PublishingJob.create({
    postId: publishedPost._id,
    postTitleSnapshot: publishedPost.title,
    businessId: business._id,
    ownerId: user._id,
    socialAccountId: igAccount._id,
    platform: "instagram",
    idempotencyKey: `demo_seed_pub_${String(publishedPost._id)}`,
    bullJobId: `demo_bull_${String(publishedPost._id)}`,
    status: "published",
    scheduledFor: yesterday,
    attempts: 1,
    maxAttempts: 3,
    startedAt: yesterday,
    completedAt: yesterday,
    providerMode: "mock_sandbox",
    providerResponse: {
      simulated: true,
      provider: "MockInstagramPublisher",
      id: "mock_ig_demo_90421",
      notice: "Demo seed sandbox publishing response.",
    },
    eventLog: [
      { timestamp: yesterday, level: "info", event: "job.scheduled", detail: "Demo seed job" },
      { timestamp: yesterday, level: "info", event: "job.published", detail: "mock_ig_demo_90421" },
    ],
  });

  await PublishedPost.create({
    postId: publishedPost._id,
    publishingJobId: pubJobSuccess._id,
    businessId: business._id,
    ownerId: user._id,
    platform: "instagram",
    providerMode: "mock_sandbox",
    externalPostId: "mock_ig_demo_90421",
    publishedAt: yesterday,
    snapshotCaption: publishedPost.caption,
    snapshotHashtags: publishedPost.hashtags,
  });

  await PublishingJob.create([
    {
      postId: scheduledPost._id,
      postTitleSnapshot: scheduledPost.title,
      businessId: business._id,
      ownerId: user._id,
      socialAccountId: liAccount._id,
      platform: "linkedin",
      idempotencyKey: `demo_seed_sched_${String(scheduledPost._id)}`,
      status: "scheduled",
      scheduledFor: inTwoDays,
      attempts: 0,
      maxAttempts: 3,
      providerMode: "mock_sandbox",
      eventLog: [
        {
          timestamp: now,
          level: "info",
          event: "job.scheduled",
          detail: `Scheduled for ${inTwoDays.toISOString()}`,
        },
      ],
    },
    {
      postId: failedPost._id,
      postTitleSnapshot: failedPost.title,
      businessId: business._id,
      ownerId: user._id,
      socialAccountId: fbAccount._id,
      platform: "instagram",
      idempotencyKey: `demo_seed_fail_${String(failedPost._id)}`,
      status: "failed",
      scheduledFor: twoDaysAgo,
      attempts: 3,
      maxAttempts: 3,
      startedAt: twoDaysAgo,
      completedAt: twoDaysAgo,
      providerMode: "mock_sandbox",
      errorMessage: "Simulated Instagram sandbox publishing failure (demo retry state)",
      providerResponse: {
        simulated: true,
        errorCode: "SANDBOX_MEDIA_TIMEOUT",
      },
      eventLog: [
        { timestamp: twoDaysAgo, level: "info", event: "job.processing_attempt", detail: "Attempt 1" },
        { timestamp: twoDaysAgo, level: "error", event: "job.attempt_failed", detail: "Sandbox timeout" },
      ],
    },
  ]);

  await ActivityLog.create([
    {
      ownerId: user._id,
      businessId: business._id as Types.ObjectId,
      actorId: user._id,
      entityType: "publishing",
      entityId: publishedPost._id as Types.ObjectId,
      action: "post.published",
      description: `Published "Ceramic Refill Vessels — Material Story" to Instagram (mock_sandbox)`,
    },
    {
      ownerId: user._id,
      businessId: business._id as Types.ObjectId,
      actorId: user._id,
      entityType: "approval",
      entityId: pendingPost._id as Types.ObjectId,
      action: "post.submitted_for_approval",
      description: `Submitted "Sea Buckthorn Barrier Balm — Autumn Edit" for editorial approval`,
    },
    {
      ownerId: user._id,
      businessId: business._id as Types.ObjectId,
      actorId: user._id,
      entityType: "publishing",
      entityId: scheduledPost._id as Types.ObjectId,
      action: "post.scheduled",
      description: `Scheduled "Hospitality Amenity Program Overview" for ${inFourDays.toDateString()}`,
    },
  ]);

  logger.info({ email: DEMO_CREDENTIALS.email }, "Seeded Postora AI demo workspace");
}

// Run directly via CLI: npm run seed
if (process.argv[1]?.includes("seed")) {
  connectDatabase()
    .then(() => ensureDemoWorkspace())
    .then(() => disconnectDatabase())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
