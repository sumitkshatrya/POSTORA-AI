import type { IPost } from "../../models/Post.js";
import type { ISocialAccount, SocialPlatform } from "../../models/SocialAccount.js";

export interface PublishPayload {
  post: IPost;
  account?: ISocialAccount | null;
  accessToken?: string;
  idempotencyKey: string;
}

export interface PublishResult {
  success: boolean;
  providerMode: "live_meta" | "mock_sandbox";
  externalPostId?: string;
  externalUrl?: string;
  rawResponse: Record<string, unknown>;
  errorMessage?: string;
  retryable?: boolean;
}

export interface PublisherProvider {
  readonly platform: SocialPlatform;
  publish(payload: PublishPayload): Promise<PublishResult>;
}
