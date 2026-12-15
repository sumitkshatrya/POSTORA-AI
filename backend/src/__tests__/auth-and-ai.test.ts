import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app.js";
import { connectDatabase, disconnectDatabase } from "../config/database.js";
import { ApprovalHistory } from "../models/ApprovalHistory.js";
import { BusinessProfile } from "../models/BusinessProfile.js";
import { MediaAsset } from "../models/MediaAsset.js";
import { Post } from "../models/Post.js";
import { User } from "../models/User.js";
import { auditGeneratedClaims } from "../services/aiService.js";

const app = createApp();

beforeAll(async () => {
  process.env.NODE_ENV = "test";
  process.env.USE_IN_MEMORY_DB = "true";
  process.env.USE_IN_MEMORY_QUEUE = "true";
  await connectDatabase();
});

afterAll(async () => {
  await disconnectDatabase();
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    BusinessProfile.deleteMany({}),
    Post.deleteMany({}),
    ApprovalHistory.deleteMany({}),
    MediaAsset.deleteMany({}),
  ]);
});

describe("Authentication, Ownership & AI Content Validation", () => {
  it("registers a user securely, prevents duplicate emails, and protects /auth/me", async () => {
    const unauth = await request(app).get("/api/v1/auth/me");
    expect(unauth.status).toBe(401);

    const reg = await request(app).post("/api/v1/auth/register").send({
      name: "Claire Mercer",
      email: "claire@postora.test",
      password: "StrongPassword123!",
      timezone: "America/New_York",
    });

    expect(reg.status).toBe(201);
    expect(reg.body.success).toBe(true);
    expect(reg.body.data.token).toBeTruthy();
    expect(reg.body.data.user.passwordHash).toBeUndefined();

    const dup = await request(app).post("/api/v1/auth/register").send({
      name: "Claire Duplicate",
      email: "claire@postora.test",
      password: "StrongPassword123!",
    });
    expect(dup.status).toBe(409);

    const login = await request(app).post("/api/v1/auth/login").send({
      email: "claire@postora.test",
      password: "StrongPassword123!",
    });
    expect(login.status).toBe(200);
    expect(login.body.data.token).toBeTruthy();

    const me = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${login.body.data.token}`);
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe("claire@postora.test");
  });

  it("validates AI generation inputs and returns grounded structured JSON", async () => {
    const reg = await request(app).post("/api/v1/auth/register").send({
      name: "Studio Owner",
      email: "owner@postora.test",
      password: "Password123!",
    });
    const token = reg.body.data.token as string;

    const bizRes = await request(app)
      .post("/api/v1/business")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: "Kestrel Ceramics",
        description: "Hand-thrown stoneware mugs and tableware fired in Portland.",
        industry: "Homeware & Craft",
        website: "https://kestrel.example.com",
        productsAndServices: ["Stoneware Pour-Over Set", "Matte Ash Dinner Plates"],
        targetAudience: "Specialty coffee drinkers and independent restaurants",
        brandVoice: "Calm, tactile, minimal",
        preferredLanguage: "English",
        brandKeywords: ["Stoneware", "PortlandCraft"],
        socialGoals: ["Showcase glaze craftsmanship"],
      });

    expect(bizRes.status).toBe(201);
    const businessId = bizRes.body.data.business._id as string;

    const invalidGen = await request(app)
      .post("/api/v1/content/generate")
      .set("Authorization", `Bearer ${token}`)
      .send({ businessId, topic: "ab" });
    expect(invalidGen.status).toBe(400);

    const gen = await request(app)
      .post("/api/v1/content/generate")
      .set("Authorization", `Bearer ${token}`)
      .send({
        businessId,
        topic: "Launching our autumn Stoneware Pour-Over Set batch",
        objective: "product_promotion",
        tone: "editorial".replace("editorial", "professional"),
        platform: "instagram",
        contentFormat: "carousel",
        language: "English",
        alternateCount: 2,
      });

    expect(gen.status).toBe(200);
    expect(gen.body.data.variants).toHaveLength(2);
    expect(gen.body.data.variants[0].caption).toContain("Kestrel Ceramics");
    expect(Array.isArray(gen.body.data.variants[0].factualClaims)).toBe(true);
  });

  it("flags unverified discounts, percentages, and guarantees during factual audit", async () => {
    const biz = new BusinessProfile({
      ownerId: "507f1f77bcf86cd799439011",
      name: "PureLeaf Tea",
      description: "Organic loose-leaf oolong tea sourced from small mountain farms.",
      industry: "Food & Beverage",
      targetAudience: "Tea enthusiasts",
      brandVoice: "Grounded",
    });

    const audited = auditGeneratedClaims(
      {
        title: "Promo",
        headline: "Guaranteed #1 tea with 40% off today!",
        caption: "Get 40% off our organic oolong tea with a 100% risk-free guarantee.",
        hashtags: ["#Tea"],
        cta: "Buy now",
        contentAngle: "Promo",
        summary: "Summary",
        suggestedTime: "Morning",
        aiRationale: "Rationale rationale",
        factualClaims: [{ claim: "Organic loose-leaf oolong tea", source: "business_profile" }],
      },
      biz,
      "Autumn oolong harvest"
    );

    const unverified = audited.filter((c) => c.source === "unverified");
    expect(unverified.length).toBeGreaterThanOrEqual(2);
  });

  it("blocks role/plan self-escalation and validates password complexity & change-password", async () => {
    const weakReg = await request(app).post("/api/v1/auth/register").send({
      name: "Weak Pw",
      email: "weak@postora.test",
      password: "onlyletters",
    });
    expect(weakReg.status).toBe(400);

    const reg = await request(app).post("/api/v1/auth/register").send({
      name: "Escalation Test",
      email: "esc@postora.test",
      password: "Password123!",
      role: "reviewer",
      plan: "agency",
    });
    expect(reg.status).toBe(201);
    expect(reg.body.data.user.role).toBe("owner");
    expect(reg.body.data.user.plan).toBe("starter");

    const token = reg.body.data.token as string;
    await request(app)
      .patch("/api/v1/auth/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ plan: "agency", name: "Updated Name" });

    const me = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${token}`);
    expect(me.body.data.user.name).toBe("Updated Name");
    expect(me.body.data.user.plan).toBe("starter");

    const badChange = await request(app)
      .post("/api/v1/auth/change-password")
      .set("Authorization", `Bearer ${token}`)
      .send({ currentPassword: "WrongPassword1!", newPassword: "NewPassword123!" });
    expect(badChange.status).toBe(401);

    const goodChange = await request(app)
      .post("/api/v1/auth/change-password")
      .set("Authorization", `Bearer ${token}`)
      .send({ currentPassword: "Password123!", newPassword: "NewPassword123!" });
    expect(goodChange.status).toBe(200);
    expect(goodChange.body.data.token).toBeTruthy();

    // Previous JWT must be revoked after password change
    const oldTokenAttempt = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${token}`);
    expect(oldTokenAttempt.status).toBe(401);

    // Fresh token issued on password change must succeed
    const freshTokenAttempt = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${goodChange.body.data.token}`);
    expect(freshTokenAttempt.status).toBe(200);
  });

  it("downgrades hallucinated business_profile claims, flags restricted claims, and enforces server-side audit on POST /posts", async () => {
    const biz = new BusinessProfile({
      ownerId: "507f1f77bcf86cd799439011",
      name: "Vespera Atelier",
      description: "Botanical apothecary formulated in Brooklyn.",
      industry: "Clean Beauty",
      brandFacts: [
        { statement: "Refillable stoneware vessels hold 500ml", category: "product", verified: true },
      ],
      restrictedClaims: ["clinically proven"],
      targetAudience: "Minimalist skincare buyers",
      brandVoice: "Calm",
    });

    const audited = auditGeneratedClaims(
      {
        title: "Launch",
        headline: "Clinically proven skincare",
        caption: "Winner of 2025 Vogue Award. Refillable stoneware vessels hold 500ml.",
        hashtags: ["#Beauty"],
        cta: "Explore",
        contentAngle: "Editorial",
        summary: "Summary",
        suggestedTime: "Morning",
        aiRationale: "Editorial rationale",
        factualClaims: [
          { claim: "Winner of 2025 Vogue Award", source: "business_profile" },
          { claim: "Refillable stoneware vessels hold 500ml", source: "business_profile" },
        ],
      },
      biz,
      "Stoneware launch"
    );

    const vogueClaim = audited.find((c) => c.claim.includes("Vogue Award"));
    expect(vogueClaim?.source).toBe("unverified");
    expect(vogueClaim?.status).toBe("unsupported");

    const verifiedClaim = audited.find((c) => c.claim.includes("500ml"));
    expect(verifiedClaim?.source).toBe("business_profile");
    expect(verifiedClaim?.status).toBe("verified");

    const restricted = audited.find((c) => c.claim.toLowerCase().includes("clinically proven"));
    expect(restricted?.status).toBe("high_risk");

    // Verify generationMeta.topic cannot whitelist unverified claims or risky patterns on POST /posts
    const reg = await request(app).post("/api/v1/auth/register").send({
      name: "Audit Guard User",
      email: "auditguard@postora.test",
      password: "Password123!",
    });
    const token = reg.body.data.token as string;
    const bizRes = await request(app)
      .post("/api/v1/business")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: "Vespera Atelier",
        description: "Botanical apothecary formulated in Brooklyn.",
        industry: "Clean Beauty",
        targetAudience: "Minimalist skincare buyers",
        brandVoice: "Calm",
      });
    const businessId = bizRes.body.data.business._id as string;

    const postRes = await request(app)
      .post("/api/v1/posts")
      .set("Authorization", `Bearer ${token}`)
      .send({
        businessId,
        title: "Promo Bypass Guard",
        platform: "instagram",
        caption: "Get 50% off with our 100% guaranteed formula today!",
        factualClaims: [{ claim: "50% off with 100% guaranteed", source: "business_profile" }],
        generationMeta: { topic: "50% off with 100% guaranteed" },
      });
    expect(postRes.status).toBe(201);
    const savedClaims = postRes.body.data.post.factualClaims as Array<{
      source: string;
      status: string;
    }>;
    expect(savedClaims.every((c) => c.source === "unverified")).toBe(true);
    expect(savedClaims.some((c) => c.status === "unsupported" || c.status === "high_risk")).toBe(true);
  });

  it("enforces cross-tenant isolation in analytics overview and magic-byte validation on media upload", async () => {
    const regA = await request(app).post("/api/v1/auth/register").send({
      name: "Tenant A",
      email: "tenanta@postora.test",
      password: "Password123!",
    });
    const tokenA = regA.body.data.token as string;
    const bizA = await request(app)
      .post("/api/v1/business")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        name: "Brand A",
        description: "Architectural furniture studio in Austin.",
        industry: "Furniture",
        targetAudience: "Architects",
        brandVoice: "Minimal",
      });
    const bizAId = bizA.body.data.business._id as string;

    const regB = await request(app).post("/api/v1/auth/register").send({
      name: "Tenant B",
      email: "tenantb@postora.test",
      password: "Password123!",
    });
    const tokenB = regB.body.data.token as string;
    const bizB = await request(app)
      .post("/api/v1/business")
      .set("Authorization", `Bearer ${tokenB}`)
      .send({
        name: "Brand B",
        description: "Independent bookstore and coffee bar.",
        industry: "Retail",
        targetAudience: "Readers",
        brandVoice: "Warm",
      });
    const bizBId = bizB.body.data.business._id as string;

    // Tenant B creates and approves a post
    const postB = await request(app)
      .post("/api/v1/posts")
      .set("Authorization", `Bearer ${tokenB}`)
      .send({
        businessId: bizBId,
        title: "Tenant B Private Post",
        platform: "linkedin",
        caption: "Independent bookstore community event.",
      });
    await request(app)
      .post(`/api/v1/posts/${postB.body.data.post._id}/approve`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({});

    // Tenant A cannot query Tenant B's businessId
    const crossQuery = await request(app)
      .get(`/api/v1/analytics/overview?businessId=${bizBId}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(crossQuery.status).toBe(404);

    // Tenant A's global analytics must NOT include Tenant B's approval decision
    const tenantAOverview = await request(app)
      .get("/api/v1/analytics/overview")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(tenantAOverview.status).toBe(200);
    expect(tenantAOverview.body.data.totals.approvalDecisionsCount).toBe(0);

    // Spoofed PNG upload must be rejected by magic-byte inspection
    const spoofedRes = await request(app)
      .post("/api/v1/media/upload")
      .set("Authorization", `Bearer ${tokenA}`)
      .attach("file", Buffer.from("not-really-a-png-file"), {
        filename: "fake.png",
        contentType: "image/png",
      });
    expect(spoofedRes.status).toBe(400);
    expect(spoofedRes.body.error.code).toBe("INVALID_IMAGE_FILE");

    // Valid PNG magic-byte upload succeeds and is listed in GET /media
    const validPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const validRes = await request(app)
      .post("/api/v1/media/upload")
      .set("Authorization", `Bearer ${tokenA}`)
      .field("businessId", bizAId)
      .attach("file", validPng, {
        filename: "valid.png",
        contentType: "image/png",
      });
    expect(validRes.status).toBe(201);
    const assetId = validRes.body.data.asset._id as string;

    const listMedia = await request(app)
      .get(`/api/v1/media?businessId=${bizAId}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(listMedia.status).toBe(200);
    expect(listMedia.body.data.assets).toHaveLength(1);

    const delMedia = await request(app)
      .delete(`/api/v1/media/${assetId}`)
      .set("Authorization", `Bearer ${tokenA}`);
    expect(delMedia.status).toBe(200);

    // Oversized upload (>8MB) should return 413 FILE_TOO_LARGE, not 500
    const oversized = Buffer.alloc(9 * 1024 * 1024, 0x41);
    const oversizedRes = await request(app)
      .post("/api/v1/media/upload")
      .set("Authorization", `Bearer ${tokenA}`)
      .attach("file", oversized, { filename: "huge.png", contentType: "image/png" });
    expect(oversizedRes.status).toBe(413);
    expect(oversizedRes.body.error.code).toBe("FILE_TOO_LARGE");
  });

  it("rejects unsafe mediaUrls, invalid query dates, negated brand claims, and redirects OAuth callback errors", async () => {
    const reg = await request(app).post("/api/v1/auth/register").send({
      name: "Guard Checker",
      email: "guardcheck@postora.test",
      password: "Password123!",
    });
    const token = reg.body.data.token as string;
    const bizRes = await request(app)
      .post("/api/v1/business")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: "Vespera Atelier",
        description: "Botanical apothecary formulated in Brooklyn.",
        industry: "Clean Beauty",
        targetAudience: "Minimalist skincare buyers",
        brandVoice: "Calm",
      });
    const businessId = bizRes.body.data.business._id as string;

    // Unsafe media URL must fail validation
    const unsafePost = await request(app)
      .post("/api/v1/posts")
      .set("Authorization", `Bearer ${token}`)
      .send({
        businessId,
        title: "Unsafe Media Test",
        platform: "instagram",
        caption: "Botanical apothecary crafted with care.",
        mediaUrls: ["javascript:alert(1)"],
      });
    expect(unsafePost.status).toBe(400);

    // Invalid date filter must fail validation cleanly
    const badDateList = await request(app)
      .get(`/api/v1/posts?businessId=${businessId}&from=not-a-date`)
      .set("Authorization", `Bearer ${token}`);
    expect(badDateList.status).toBe(400);

    // Negated claim must NOT pass as verified against positive profile facts
    const bizDoc = await BusinessProfile.findById(businessId);
    const negatedAudit = auditGeneratedClaims(
      {
        title: "Negated Claim",
        headline: "Botanical apothecary",
        caption: "Not formulated in Brooklyn.",
        hashtags: ["#Beauty"],
        cta: "Explore",
        contentAngle: "Editorial",
        summary: "Summary",
        suggestedTime: "Morning",
        aiRationale: "Editorial rationale",
        factualClaims: [{ claim: "Not formulated in Brooklyn", source: "business_profile" }],
      },
      bizDoc!,
      "Brand story"
    );
    expect(negatedAudit[0]?.source).toBe("unverified");
    expect(negatedAudit[0]?.status).toBe("unsupported");

    // OAuth callback with missing/invalid parameters redirects back to frontend error URL
    const oauthErr = await request(app).get("/api/v1/social-accounts/oauth/meta/callback");
    expect(oauthErr.status).toBe(302);
    expect(oauthErr.headers.location).toContain("/connections?oauth=error&reason=");
  });
});
