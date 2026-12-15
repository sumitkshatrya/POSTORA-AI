import { Router, type Request, type Response } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import { env } from "../config/env.js";
import { authenticate } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { BusinessProfile } from "../models/BusinessProfile.js";
import { SocialAccount } from "../models/SocialAccount.js";
import { recordActivity } from "../services/activityService.js";
import { encryptSecret, signHmacState, verifyHmacState } from "../utils/crypto.js";
import { AppError } from "../utils/errors.js";

const router = Router();

const connectAccountSchema = z.object({
  businessId: z.string().min(1),
  platform: z.enum(["instagram", "facebook", "linkedin", "x"]),
  accountName: z.string().trim().min(2).max(120),
  handle: z.string().trim().min(2).max(100),
  externalAccountId: z.string().trim().min(2).max(160).optional(),
  connectionMode: z.enum(["oauth", "mock_sandbox"]).default("mock_sandbox"),
  accessToken: z.string().trim().optional(),
  tokenExpiresInSeconds: z.coerce.number().int().positive().optional(),
  pageCategory: z.string().trim().max(100).optional(),
});

// Meta OAuth callback must be reachable without Bearer header (state carries signed context)
router.get("/oauth/meta/callback", async (req: Request, res: Response) => {
  const clientOrigin = env.CLIENT_ORIGIN.replace(/\/+$/, "");
  try {
    const code = String(req.query.code || "");
    const stateRaw = String(req.query.state || "");
    const oauthError = req.query.error ? String(req.query.error) : "";

    if (oauthError) {
      res.redirect(`${clientOrigin}/connections?oauth=error&reason=${encodeURIComponent(oauthError)}`);
      return;
    }

    if (!code || !stateRaw) {
      res.redirect(`${clientOrigin}/connections?oauth=error&reason=missing_code_or_state`);
      return;
    }

    if (!env.META_APP_ID || !env.META_APP_SECRET) {
      res.redirect(`${clientOrigin}/connections?oauth=error&reason=oauth_not_configured`);
      return;
    }

    const state = verifyHmacState<{
      ownerId: string;
      businessId: string;
      platform: "facebook" | "instagram";
      exp: number;
    }>(stateRaw);

    if (!state.exp || state.exp < Date.now()) {
      res.redirect(`${clientOrigin}/connections?oauth=error&reason=oauth_state_expired`);
      return;
    }

    const redirectUri =
      env.META_OAUTH_REDIRECT_URI ||
      `${env.PUBLIC_API_URL.replace(/\/+$/, "")}/api/v1/social-accounts/oauth/meta/callback`;

    const tokenUrl = new URL(`https://graph.facebook.com/${env.META_GRAPH_API_VERSION}/oauth/access_token`);
    tokenUrl.searchParams.set("client_id", env.META_APP_ID);
    tokenUrl.searchParams.set("client_secret", env.META_APP_SECRET);
    tokenUrl.searchParams.set("redirect_uri", redirectUri);
    tokenUrl.searchParams.set("code", code);

    const tokenRes = await fetch(tokenUrl, { signal: AbortSignal.timeout(15_000) });
    const tokenJson = (await tokenRes.json()) as {
      access_token?: string;
      expires_in?: number;
      error?: { message?: string };
    };

    if (!tokenRes.ok || !tokenJson.access_token) {
      const reason = tokenJson.error?.message || "oauth_exchange_failed";
      res.redirect(`${clientOrigin}/connections?oauth=error&reason=${encodeURIComponent(reason)}`);
      return;
    }

    const pagesRes = await fetch(
      `https://graph.facebook.com/${env.META_GRAPH_API_VERSION}/me/accounts?fields=id,name,access_token,instagram_business_account{id,username}&access_token=${encodeURIComponent(
        tokenJson.access_token
      )}`,
      { signal: AbortSignal.timeout(15_000) }
    );
    const pagesJson = (await pagesRes.json()) as {
      data?: Array<{
        id: string;
        name: string;
        access_token?: string;
        instagram_business_account?: { id: string; username?: string };
      }>;
    };

    const firstPage = pagesJson.data?.[0];
    if (!firstPage) {
      res.redirect(`${clientOrigin}/connections?oauth=error&reason=no_pages_found`);
      return;
    }

    const targetIsIg = state.platform === "instagram";
    if (targetIsIg && !firstPage.instagram_business_account?.id) {
      res.redirect(`${clientOrigin}/connections?oauth=error&reason=no_ig_business_account`);
      return;
    }

    const externalId = targetIsIg
      ? firstPage.instagram_business_account!.id
      : firstPage.id;
    const displayName = targetIsIg
      ? firstPage.instagram_business_account!.username || `${firstPage.name} IG`
      : firstPage.name;
    const handle = targetIsIg
      ? `@${firstPage.instagram_business_account!.username || firstPage.name.toLowerCase().replace(/\s+/g, "")}`
      : `@${firstPage.name.toLowerCase().replace(/\s+/g, "")}`;
    const pageToken = firstPage.access_token || tokenJson.access_token;
    const expiresAt = tokenJson.expires_in
      ? new Date(Date.now() + tokenJson.expires_in * 1000)
      : undefined;

    const account = await SocialAccount.findOneAndUpdate(
      {
        ownerId: new Types.ObjectId(state.ownerId),
        businessId: new Types.ObjectId(state.businessId),
        platform: state.platform,
      },
      {
        $set: {
          accountName: displayName,
          handle,
          externalAccountId: externalId,
          connectionMode: "oauth",
          status: "connected",
          encryptedAccessToken: encryptSecret(pageToken),
          ...(expiresAt ? { tokenExpiresAt: expiresAt } : {}),
        },
      },
      { upsert: true, new: true, runValidators: true }
    );

    await recordActivity({
      ownerId: new Types.ObjectId(state.ownerId),
      businessId: new Types.ObjectId(state.businessId),
      actorId: new Types.ObjectId(state.ownerId),
      entityType: "account",
      entityId: account._id as Types.ObjectId,
      action: "social_account.oauth_connected",
      description: `Connected ${state.platform} via Meta OAuth (${handle})`,
    });

    res.redirect(`${clientOrigin}/connections?oauth=connected&platform=${state.platform}`);
  } catch (err) {
    const reason = err instanceof Error ? err.message : "oauth_callback_failed";
    res.redirect(`${clientOrigin}/connections?oauth=error&reason=${encodeURIComponent(reason)}`);
  }
});

router.use(authenticate);

router.get("/", async (req: Request, res: Response, next) => {
  try {
    const filter: Record<string, unknown> = { ownerId: req.user!._id };
    if (req.query.businessId) {
      filter.businessId = String(req.query.businessId);
    }
    const accounts = await SocialAccount.find(filter).sort({ createdAt: -1 });
    res.json({ success: true, data: { accounts } });
  } catch (err) {
    next(err);
  }
});

router.get("/oauth/meta/url", async (req: Request, res: Response, next) => {
  try {
    const businessId = String(req.query.businessId || "");
    const platform = String(req.query.platform || "facebook");

    if (!["facebook", "instagram"].includes(platform)) {
      throw new AppError(400, "UNSUPPORTED_OAUTH_PLATFORM", "Meta OAuth supports facebook and instagram only");
    }

    const business = await BusinessProfile.findOne({
      _id: businessId,
      ownerId: req.user!._id,
    });
    if (!business) {
      throw new AppError(404, "BUSINESS_NOT_FOUND", "Brand workspace not found");
    }

    const redirectUri =
      env.META_OAUTH_REDIRECT_URI ||
      (env.PUBLIC_API_URL
        ? `${env.PUBLIC_API_URL.replace(/\/$/, "")}/api/v1/social-accounts/oauth/meta/callback`
        : "");

    if (!env.META_APP_ID || !env.META_APP_SECRET || !redirectUri) {
      throw new AppError(
        501,
        "OAUTH_NOT_CONFIGURED",
        "Meta OAuth requires META_APP_ID, META_APP_SECRET, and PUBLIC_API_URL (or META_OAUTH_REDIRECT_URI) on the backend."
      );
    }

    const state = signHmacState({
      ownerId: String(req.user!._id),
      businessId: String(business._id),
      platform,
      exp: Date.now() + 10 * 60 * 1000,
    });

    const scope =
      platform === "instagram"
        ? "pages_show_list,instagram_basic,instagram_content_publish"
        : "pages_show_list,pages_manage_posts,pages_read_engagement";

    const authUrl = new URL(`https://www.facebook.com/${env.META_GRAPH_API_VERSION}/dialog/oauth`);
    authUrl.searchParams.set("client_id", env.META_APP_ID);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("state", state);
    authUrl.searchParams.set("scope", scope);

    res.json({ success: true, data: { url: authUrl.toString() } });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/connect",
  validateBody(connectAccountSchema),
  async (req: Request, res: Response, next) => {
    try {
      const user = req.user!;
      const body = req.body as z.infer<typeof connectAccountSchema>;

      const business = await BusinessProfile.findOne({
        _id: body.businessId,
        ownerId: user._id,
      });
      if (!business) {
        throw new AppError(404, "BUSINESS_NOT_FOUND", "Brand workspace not found");
      }

      if (body.connectionMode === "oauth" && (body.platform === "linkedin" || body.platform === "x")) {
        throw new AppError(
          400,
          "PROVIDER_OAUTH_NOT_IMPLEMENTED",
          `Live OAuth publishing for ${body.platform} is not yet implemented. Use mock_sandbox mode for testing.`
        );
      }

      if (body.connectionMode === "oauth" && !body.accessToken) {
        throw new AppError(
          400,
          "ACCESS_TOKEN_REQUIRED",
          "An OAuth access token is required for live OAuth mode; otherwise choose mock_sandbox."
        );
      }

      const normalizedHandle = body.handle.startsWith("@") ? body.handle : `@${body.handle}`;
      const encryptedAccessToken =
        body.connectionMode === "oauth" && body.accessToken
          ? encryptSecret(body.accessToken)
          : undefined;

      const tokenExpiresAt =
        body.connectionMode === "oauth" && body.tokenExpiresInSeconds
          ? new Date(Date.now() + body.tokenExpiresInSeconds * 1000)
          : undefined;

      const updateOps: Record<string, unknown> = {
        $set: {
          accountName: body.accountName,
          handle: normalizedHandle,
          externalAccountId:
            body.externalAccountId || `sandbox_${body.platform}_${String(business._id).slice(-6)}`,
          connectionMode: body.connectionMode,
          status: "connected",
          ...(encryptedAccessToken ? { encryptedAccessToken } : {}),
          ...(tokenExpiresAt ? { tokenExpiresAt } : {}),
          metadata: {
            pageCategory: body.pageCategory || business.industry,
          },
        },
      };

      if (body.connectionMode === "mock_sandbox") {
        updateOps.$unset = { encryptedAccessToken: 1, tokenExpiresAt: 1 };
      }

      const account = await SocialAccount.findOneAndUpdate(
        {
          ownerId: user._id,
          businessId: business._id,
          platform: body.platform,
        },
        updateOps,
        { new: true, upsert: true, runValidators: true }
      );

      await recordActivity({
        ownerId: user._id,
        businessId: business._id as Types.ObjectId,
        actorId: user._id,
        entityType: "account",
        entityId: account._id as Types.ObjectId,
        action: "social_account.connected",
        description: `Connected ${body.platform} (${body.connectionMode}) as ${normalizedHandle}`,
      });

      res.status(201).json({ success: true, data: { account } });
    } catch (err) {
      next(err);
    }
  }
);

router.patch("/:id/disconnect", async (req: Request, res: Response, next) => {
  try {
    const user = req.user!;
    const account = await SocialAccount.findOneAndUpdate(
      { _id: req.params.id, ownerId: user._id },
      { $set: { status: "disconnected" }, $unset: { encryptedAccessToken: 1, tokenExpiresAt: 1 } },
      { new: true }
    );
    if (!account) {
      throw new AppError(404, "ACCOUNT_NOT_FOUND", "Social account not found");
    }

    await recordActivity({
      ownerId: user._id,
      businessId: account.businessId,
      actorId: user._id,
      entityType: "account",
      entityId: account._id as Types.ObjectId,
      action: "social_account.disconnected",
      description: `Disconnected ${account.platform} (${account.handle})`,
    });

    res.json({ success: true, data: { account } });
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", async (req: Request, res: Response, next) => {
  try {
    const deleted = await SocialAccount.findOneAndDelete({
      _id: req.params.id,
      ownerId: req.user!._id,
    });
    if (!deleted) {
      throw new AppError(404, "ACCOUNT_NOT_FOUND", "Social account not found");
    }
    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    next(err);
  }
});

export default router;
