import type { SocialPlatform } from "../../models/SocialAccount.js";
import { FacebookPublisher } from "./FacebookPublisher.js";
import { InstagramPublisher } from "./InstagramPublisher.js";
import type { PublisherProvider } from "./PublisherProvider.js";
import { SandboxSocialPublisher } from "./SandboxSocialPublisher.js";

const providers: Record<SocialPlatform, PublisherProvider> = {
  facebook: new FacebookPublisher(),
  instagram: new InstagramPublisher(),
  linkedin: new SandboxSocialPublisher("linkedin"),
  x: new SandboxSocialPublisher("x"),
};

export function getPublisherProvider(platform: SocialPlatform): PublisherProvider {
  return providers[platform];
}
