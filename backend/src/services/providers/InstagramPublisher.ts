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

export class InstagramPublisher implements PublisherProvider {
  public readonly platform = "instagram" as const;

  public async publish(payload: PublishPayload): Promise<PublishResult> {
    const { post, account, accessToken, idempotencyKey } = payload;

    // Official Instagram Graph API container + publish flow when OAuth credentials exist
    if (
      account &&
      account.connectionMode === "oauth" &&
      accessToken &&
      env.META_APP_ID &&
      env.META_APP_SECRET
    ) {
      if (!post.mediaUrls.length) {
        return {
          success: false,
          providerMode: "live_meta",
          rawResponse: { error: "Instagram Graph API requires an image/media URL" },
          errorMessage: "Instagram publishing requires at least one attached media asset",
          retryable: false,
        };
      }

      const publicImageUrl = resolvePublicHttpsMediaUrl(post.mediaUrls[0]);
      if (!publicImageUrl) {
        return {
          success: false,
          providerMode: "live_meta",
          rawResponse: {
            error: "Instagram Graph API requires a publicly reachable HTTPS image URL",
            mediaUrl: post.mediaUrls[0],
          },
          errorMessage:
            "Instagram Graph API cannot fetch local/relative media URLs. Configure PUBLIC_API_URL (HTTPS) or cloud object storage.",
          retryable: false,
        };
      }

      const caption = [post.caption, post.hashtags.join(" ")].filter(Boolean).join("\n\n");
      const createRes = await fetch(
        `https://graph.facebook.com/${env.META_GRAPH_API_VERSION}/${encodeURIComponent(
          account.externalAccountId
        )}/media`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(20_000),
          body: JSON.stringify({
            image_url: publicImageUrl,
            caption,
            access_token: accessToken,
          }),
        }
      );

      const createBody = await parseJsonSafe(createRes);
      if (!createRes.ok || !createBody.id) {
        return {
          success: false,
          providerMode: "live_meta",
          rawResponse: createBody,
          errorMessage: "Failed to create Instagram media container",
          retryable: createRes.status >= 500 || createRes.status === 429,
        };
      }

      const creationId = String(createBody.id);
      // Poll container readiness briefly if Meta reports IN_PROGRESS
      for (let poll = 0; poll < 4; poll++) {
        const statusRes = await fetch(
          `https://graph.facebook.com/${env.META_GRAPH_API_VERSION}/${encodeURIComponent(
            creationId
          )}?fields=status_code&access_token=${encodeURIComponent(accessToken)}`,
          { signal: AbortSignal.timeout(10_000) }
        );
        const statusBody = await parseJsonSafe(statusRes);
        const statusCode = String(statusBody.status_code || "");
        if (statusCode === "FINISHED" || !statusCode) break;
        if (statusCode === "ERROR" || statusCode === "EXPIRED") {
          return {
            success: false,
            providerMode: "live_meta",
            rawResponse: statusBody,
            errorMessage: `Instagram media container failed with status ${statusCode}`,
            retryable: false,
          };
        }
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }

      const publishRes = await fetch(
        `https://graph.facebook.com/${env.META_GRAPH_API_VERSION}/${encodeURIComponent(
          account.externalAccountId
        )}/media_publish`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(20_000),
          body: JSON.stringify({
            creation_id: creationId,
            access_token: accessToken,
          }),
        }
      );

      const publishBody = await parseJsonSafe(publishRes);
      if (!publishRes.ok) {
        return {
          success: false,
          providerMode: "live_meta",
          rawResponse: publishBody,
          errorMessage: "Failed to publish Instagram media container",
          retryable: publishRes.status >= 500 || publishRes.status === 429,
        };
      }

      const publishedId = String(publishBody.id || "");
      let externalUrl: string | undefined;
      if (publishedId) {
        try {
          const permalinkRes = await fetch(
            `https://graph.facebook.com/${env.META_GRAPH_API_VERSION}/${encodeURIComponent(
              publishedId
            )}?fields=permalink&access_token=${encodeURIComponent(accessToken)}`,
            { signal: AbortSignal.timeout(8_000) }
          );
          const permalinkBody = await parseJsonSafe(permalinkRes);
          if (typeof permalinkBody.permalink === "string") {
            externalUrl = permalinkBody.permalink;
          }
        } catch {
          // Non-fatal: externalPostId is already recorded
        }
      }

      return {
        success: true,
        providerMode: "live_meta",
        externalPostId: publishedId,
        externalUrl,
        rawResponse: publishBody,
      };
    }

    // Clearly labelled Mock Sandbox Provider
    const shouldSimulateFailure =
      post.caption.includes("[SIMULATE_PUBLISH_ERROR]") ||
      (env.MOCK_PUBLISHING_FAILURE_RATE > 0 && Math.random() < env.MOCK_PUBLISHING_FAILURE_RATE);

    if (shouldSimulateFailure) {
      return {
        success: false,
        providerMode: "mock_sandbox",
        rawResponse: {
          simulated: true,
          provider: "MockInstagramPublisher",
          idempotencyKey,
          errorCode: "SANDBOX_MEDIA_TIMEOUT",
          message:
            "Simulated Instagram sandbox error (clearly labelled mock provider; no real Instagram post attempted).",
        },
        errorMessage: "Simulated Instagram sandbox publishing failure",
        retryable: true,
      };
    }

    const mockId = `mock_ig_${Date.now()}_${idempotencyKey.slice(0, 8)}`;
    return {
      success: true,
      providerMode: "mock_sandbox",
      externalPostId: mockId,
      rawResponse: {
        simulated: true,
        provider: "MockInstagramPublisher",
        notice: "Sandbox simulation only — official Instagram Graph API credentials not configured.",
        id: mockId,
        handle: account?.handle || "@sandbox.brand",
        mediaAttached: post.mediaUrls.length,
        idempotencyKey,
        publishedAt: new Date().toISOString(),
      },
    };
  }
}
