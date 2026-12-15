import { env } from "../../config/env.js";
import type { PublisherProvider, PublishPayload, PublishResult } from "./PublisherProvider.js";

function resolvePublicHttpsMediaUrl(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  if (rawUrl.startsWith("https://")) return rawUrl;
  if (rawUrl.startsWith("/") && env.PUBLIC_API_URL.startsWith("https://")) {
    return `${env.PUBLIC_API_URL.replace(/\/$/, "")}${rawUrl}`;
  }
  return null;
}

async function parseJsonSafe(response: Response): Promise<Record<string, unknown>> {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { rawBody: text.slice(0, 400) };
  }
}

export class FacebookPublisher implements PublisherProvider {
  public readonly platform = "facebook" as const;

  public async publish(payload: PublishPayload): Promise<PublishResult> {
    const { post, account, accessToken, idempotencyKey } = payload;

    // Official Meta Graph API path when OAuth account + credentials are active
    if (
      account &&
      account.connectionMode === "oauth" &&
      accessToken &&
      env.META_APP_ID &&
      env.META_APP_SECRET
    ) {
      const message = [post.caption, post.hashtags.join(" ")].filter(Boolean).join("\n\n");
      const firstMedia = post.mediaUrls[0];
      const publicImageUrl = resolvePublicHttpsMediaUrl(firstMedia);

      if (firstMedia && !publicImageUrl) {
        return {
          success: false,
          providerMode: "live_meta",
          rawResponse: {
            error: "Facebook Graph API requires a publicly accessible HTTPS image URL",
            mediaUrl: firstMedia,
          },
          errorMessage:
            "Facebook photo publishing requires a public HTTPS media URL (configure PUBLIC_API_URL or cloud media storage).",
          retryable: false,
        };
      }

      const isPhotoPost = Boolean(publicImageUrl);
      const endpoint = `https://graph.facebook.com/${env.META_GRAPH_API_VERSION}/${encodeURIComponent(
        account.externalAccountId
      )}/${isPhotoPost ? "photos" : "feed"}`;

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(20_000),
        body: JSON.stringify(
          isPhotoPost
            ? {
                url: publicImageUrl,
                caption: message,
                access_token: accessToken,
              }
            : {
                message,
                access_token: accessToken,
              }
        ),
      });

      const body = await parseJsonSafe(response);
      if (!response.ok) {
        return {
          success: false,
          providerMode: "live_meta",
          rawResponse: body,
          errorMessage: `Meta Graph API error (${response.status})`,
          retryable: response.status >= 500 || response.status === 429,
        };
      }

      const id = String(body.post_id || body.id || "");
      return {
        success: true,
        providerMode: "live_meta",
        externalPostId: id,
        externalUrl: id ? `https://www.facebook.com/${id}` : undefined,
        rawResponse: body,
      };
    }

    // Clearly labelled Mock Sandbox Provider when official Meta OAuth credentials are unavailable
    const shouldSimulateFailure =
      post.caption.includes("[SIMULATE_PUBLISH_ERROR]") ||
      (env.MOCK_PUBLISHING_FAILURE_RATE > 0 && Math.random() < env.MOCK_PUBLISHING_FAILURE_RATE);

    if (shouldSimulateFailure) {
      return {
        success: false,
        providerMode: "mock_sandbox",
        rawResponse: {
          simulated: true,
          provider: "MockFacebookPublisher",
          idempotencyKey,
          errorCode: "SANDBOX_RATE_LIMIT",
          message:
            "Simulated sandbox publishing failure (clearly labelled mock provider; no real Facebook post attempted).",
        },
        errorMessage: "Simulated Facebook sandbox API transient failure",
        retryable: true,
      };
    }

    const mockId = `mock_fb_${Date.now()}_${idempotencyKey.slice(0, 8)}`;
    return {
      success: true,
      providerMode: "mock_sandbox",
      externalPostId: mockId,
      rawResponse: {
        simulated: true,
        provider: "MockFacebookPublisher",
        notice: "Sandbox simulation only — official Meta Graph API credentials not configured.",
        id: mockId,
        pageHandle: account?.handle || "@sandbox-page",
        mediaAttached: post.mediaUrls.length,
        idempotencyKey,
        publishedAt: new Date().toISOString(),
      },
    };
  }
}
