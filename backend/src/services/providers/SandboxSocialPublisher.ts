import { env } from "../../config/env.js";
import type { SocialPlatform } from "../../models/SocialAccount.js";
import type { PublisherProvider, PublishPayload, PublishResult } from "./PublisherProvider.js";

export class SandboxSocialPublisher implements PublisherProvider {
  public readonly platform: SocialPlatform;

  constructor(platform: "linkedin" | "x") {
    this.platform = platform;
  }

  public async publish(payload: PublishPayload): Promise<PublishResult> {
    const { post, account, idempotencyKey } = payload;

    const shouldSimulateFailure =
      post.caption.includes("[SIMULATE_PUBLISH_ERROR]") ||
      (env.MOCK_PUBLISHING_FAILURE_RATE > 0 && Math.random() < env.MOCK_PUBLISHING_FAILURE_RATE);

    if (shouldSimulateFailure) {
      return {
        success: false,
        providerMode: "mock_sandbox",
        rawResponse: {
          simulated: true,
          provider: `Mock${this.platform.toUpperCase()}Publisher`,
          idempotencyKey,
          errorCode: "SANDBOX_UPSTREAM_503",
        },
        errorMessage: `Simulated ${this.platform} sandbox failure`,
        retryable: true,
      };
    }

    const mockId = `mock_${this.platform}_${Date.now()}_${idempotencyKey.slice(0, 8)}`;
    return {
      success: true,
      providerMode: "mock_sandbox",
      externalPostId: mockId,
      rawResponse: {
        simulated: true,
        provider: `Mock${this.platform.toUpperCase()}Publisher`,
        notice: `Sandbox simulation only — no external ${this.platform} post was sent.`,
        id: mockId,
        handle: account?.handle || `@sandbox_${this.platform}`,
        idempotencyKey,
        publishedAt: new Date().toISOString(),
      },
    };
  }
}
