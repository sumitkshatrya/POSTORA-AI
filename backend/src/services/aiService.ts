import { z } from "zod";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import type { IBusinessProfile } from "../models/BusinessProfile.js";
import type { ClaimStatus, ContentFormat, IFactualClaim } from "../models/Post.js";
import type { SocialPlatform } from "../models/SocialAccount.js";
import { AppError } from "../utils/errors.js";

export const CONTENT_OBJECTIVES = [
  "brand_awareness",
  "engagement",
  "lead_generation",
  "product_promotion",
  "education",
  "community_building",
] as const;

export const TONE_OPTIONS = [
  "professional",
  "friendly",
  "witty",
  "inspirational",
  "luxury",
  "conversational",
  "bold",
  "educational",
] as const;

export type ContentObjective = (typeof CONTENT_OBJECTIVES)[number];
export type ToneOption = (typeof TONE_OPTIONS)[number];

export interface GenerateContentInput {
  business: IBusinessProfile;
  topic: string;
  objective: ContentObjective;
  targetAudience?: string;
  tone: ToneOption;
  platform: SocialPlatform;
  contentFormat: ContentFormat;
  language: string;
  ctaPreference?: string;
  keywords?: string[];
  alternateCount?: number;
}

export const factualClaimOutputSchema = z.object({
  claim: z.string().min(1),
  source: z.enum(["business_profile", "user_input", "unverified"]),
  status: z.enum(["verified", "unsupported", "needs_review", "high_risk"]).optional(),
  warning: z
    .string()
    .nullish()
    .transform((v) => v || undefined)
    .optional(),
  explanation: z
    .string()
    .nullish()
    .transform((v) => v || undefined)
    .optional(),
});

export const generatedVariantSchema = z.object({
  title: z.string().min(3).max(180),
  caption: z.string().min(10).max(5000),
  hashtags: z.array(z.string().min(1)).max(20),
  cta: z.string().min(2).max(400),
  headline: z.string().min(3).max(300),
  contentAngle: z.string().min(3).max(500),
  summary: z.string().min(5).max(600),
  suggestedTime: z.string().min(3).max(160),
  aiRationale: z.string().min(10).max(1200),
  factualClaims: z.array(factualClaimOutputSchema),
});

export const aiBatchResponseSchema = z.object({
  variants: z.array(generatedVariantSchema).min(1).max(3),
});

export type GeneratedVariant = z.infer<typeof generatedVariantSchema>;

export interface TokenUsageMeta {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  estimatedCostUsd?: number;
}

export interface GenerateContentResult {
  variants: GeneratedVariant[];
  provider: string;
  model: string;
  isFallback: boolean;
  usage?: TokenUsageMeta;
  providerError?: string;
}

const RISKY_CLAIM_PATTERNS: Array<{ regex: RegExp; reason: string; severity: ClaimStatus }> = [
  {
    regex: /\b\d{1,3}%\s*(?:off|discount|save|faster|increase|growth|roi|reduction|more|less)\b/gi,
    reason: "Contains a quantitative percentage or discount claim not verified in Brand Facts.",
    severity: "high_risk",
  },
  {
    regex:
      /\b(?:guarantee[ds]?|100%|risk-free|money[- ]back|proven to|clinically|certified|fda[- ]approved|patented)\b/gi,
    reason:
      "Contains an absolute guarantee, certification, or clinical claim requiring documented proof.",
    severity: "high_risk",
  },
  {
    regex: /\b(?:#1|number one|best-selling|award[- ]winning|market leader|industry[- ]leading)\b/gi,
    reason: "Contains a superlative market ranking or award claim requiring substantiation.",
    severity: "high_risk",
  },
  {
    regex: /\$\d+(?:[.,]\d+)?\s*(?:off|discount|credit|worth|only|starting at)\b/gi,
    reason: "Contains a specific promotional pricing or credit figure not grounded in Brand Facts.",
    severity: "high_risk",
  },
  {
    regex: /\b\d{1,3}(?:,\d{3})+\+?\s*(?:customers|clients|users|reviews|teams|brands|people)\b/gi,
    reason: "Contains a customer-scale statistic that must be verified against Brand Facts.",
    severity: "needs_review",
  },
  {
    regex: /\b(?:since|founded in|established in)\s*(?:19|20)\d{2}\b/gi,
    reason: "Contains a historical founding date that should match verified Brand Facts.",
    severity: "needs_review",
  },
];

function buildTrustedCorpus(business: IBusinessProfile): string {
  const verifiedFacts = (business.brandFacts || [])
    .filter((f) => f.verified !== false)
    .map((f) => f.statement);

  return [
    business.name,
    business.description,
    business.industry,
    business.website || "",
    ...(business.productsAndServices || []),
    ...verifiedFacts,
    business.targetAudience,
  ]
    .join(" ")
    .toLowerCase();
}

function normalizeClaimText(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s%$]/g, " ").replace(/\s+/g, " ").trim();
}

const NEGATION_WORDS = new Set(["not", "never", "no", "without", "zero", "neither", "none"]);

function claimMatchesTrustedCorpus(claim: string, trustedCorpus: string): boolean {
  const normalized = normalizeClaimText(claim);
  if (normalized.length <= 4) return false;
  const normalizedCorpus = normalizeClaimText(trustedCorpus);
  if (normalizedCorpus.includes(normalized)) return true;

  const tokens = normalized.split(/\s+/).filter(Boolean);
  // If claim introduces negation absent from trusted corpus, require human verification
  for (const neg of NEGATION_WORDS) {
    if (tokens.includes(neg) && !new RegExp(`\\b${neg}\\b`).test(normalizedCorpus)) {
      return false;
    }
  }

  const corpusTokens = new Set(normalizedCorpus.split(/\s+/).filter(Boolean));
  const significantTokens = tokens.filter(
    (w) => w.length > 3 && !["with", "that", "this", "from", "your", "have"].includes(w)
  );
  if (significantTokens.length === 0) return false;

  const matched = significantTokens.filter((w) => corpusTokens.has(w));
  return matched.length / significantTokens.length >= 0.8;
}

export function auditPostContentClaims(
  fields: {
    headline?: string;
    caption: string;
    cta?: string;
    factualClaims?: IFactualClaim[];
  },
  business: IBusinessProfile,
  _topic = ""
): IFactualClaim[] {
  const trustedCorpus = buildTrustedCorpus(business);
  const restrictedList = (business.restrictedClaims || [])
    .map((r) => r.trim())
    .filter(Boolean);
  const fullText = `${fields.headline || ""} ${fields.caption} ${fields.cta || ""}`;
  const fullTextLower = fullText.toLowerCase();

  const audited: IFactualClaim[] = (fields.factualClaims || []).map((c) => {
    const appearsInTrusted = claimMatchesTrustedCorpus(c.claim, trustedCorpus);
    const matchesRestricted = restrictedList.some((r) =>
      c.claim.toLowerCase().includes(r.toLowerCase())
    );

    if (matchesRestricted) {
      return {
        claim: c.claim,
        source: "unverified",
        status: "high_risk",
        warning: "Matches a restricted claim defined in your Brand Workspace.",
        explanation: "Flagged because this statement overlaps with a restricted claim policy.",
      };
    }

    if (c.source === "business_profile" && !appearsInTrusted) {
      return {
        claim: c.claim,
        source: "unverified",
        status: "unsupported",
        warning:
          "Downgraded from business_profile: claim could not be verified against stored Brand Facts or Business Profile.",
        explanation:
          "No matching evidence found in Brand Profile description, products, or verified Brand Facts.",
      };
    }

    if (c.source === "unverified") {
      return {
        claim: c.claim,
        source: "unverified",
        status: c.status || "needs_review",
        warning: c.warning || "Flagged for editorial review before approval.",
        explanation:
          c.explanation || "AI marked this claim as unverified against your Brand Workspace.",
      };
    }

    if (c.source === "user_input") {
      return {
        claim: c.claim,
        source: "user_input",
        status: appearsInTrusted ? "verified" : "needs_review",
        warning: appearsInTrusted ? undefined : c.warning,
        explanation:
          c.explanation ||
          (appearsInTrusted
            ? "Provided in creative brief and consistent with brand context."
            : "Provided in creative brief; verify exact wording before approval."),
      };
    }

    return {
      claim: c.claim,
      source: "business_profile",
      status: "verified",
      explanation: "Grounded in stored Business Profile or verified Brand Facts.",
    };
  });

  // Check restricted claims directly in copy
  for (const restricted of restrictedList) {
    if (fullTextLower.includes(restricted.toLowerCase())) {
      const alreadyListed = audited.some((a) =>
        a.claim.toLowerCase().includes(restricted.toLowerCase())
      );
      if (!alreadyListed) {
        audited.push({
          claim: `Restricted phrase detected: "${restricted}"`,
          source: "unverified",
          status: "high_risk",
          warning: "Matches a restricted claim configured for this brand.",
          explanation: "Remove or replace this restricted phrase before submitting for approval.",
        });
      }
    }
  }

  // Global regex scan across copy for risky unverified phrases
  for (const pattern of RISKY_CLAIM_PATTERNS) {
    const matches = fullText.matchAll(pattern.regex);
    for (const match of matches) {
      const matchedPhrase = match[0];
      if (!trustedCorpus.includes(matchedPhrase.toLowerCase())) {
        const alreadyListed = audited.some((a) =>
          a.claim.toLowerCase().includes(matchedPhrase.toLowerCase())
        );
        if (!alreadyListed) {
          audited.push({
            claim: `Detected phrase: "${matchedPhrase}"`,
            source: "unverified",
            status: pattern.severity,
            warning: pattern.reason,
            explanation: pattern.reason,
          });
        }
      }
    }
  }

  return audited;
}

export function auditGeneratedClaims(
  variant: GeneratedVariant,
  business: IBusinessProfile,
  topic: string
): IFactualClaim[] {
  return auditPostContentClaims(
    {
      headline: variant.headline,
      caption: variant.caption,
      cta: variant.cta,
      factualClaims: variant.factualClaims,
    },
    business,
    topic
  );
}

function buildSystemPrompt(): string {
  return [
    "You are Postora AI, a senior editorial brand strategist and social media director.",
    "STRICT GROUNDING RULES:",
    "1. Use ONLY facts provided in the Business Profile, verified Brand Facts, and User Brief as trusted claims.",
    "2. NEVER invent product specifications, pricing, discounts, statistics, customer counts, testimonials, awards, or guarantees.",
    "3. NEVER use any phrase listed in restrictedClaims.",
    "4. If a sentence expresses an illustrative perspective or unverified assertion, list it in factualClaims with source: 'unverified' and a clear warning for human review.",
    "5. Strictly follow the requested output language for ALL copy (title, headline, caption, CTA, hashtags).",
    "6. Tailor structure, pacing, length, and formatting natively to both the target platform and contentFormat (e.g., reel_script includes HOOK / VISUAL / VOICEOVER / ON-SCREEN TEXT / CTA; carousel includes Slide 1..Slide N; thread includes 1/, 2/, 3/).",
    "7. When multiple variants are requested, ensure each variant uses a genuinely distinct strategic angle, opening hook, and structure.",
    "8. Output valid JSON matching the requested schema with no markdown fences.",
  ].join("\n");
}

function buildUserPrompt(input: GenerateContentInput, count: number): string {
  const platformGuidance: Record<SocialPlatform, string> = {
    instagram:
      "Visual-first hook on line 1, scannable short paragraphs, 5-8 curated hashtags, clear CTA.",
    facebook:
      "Conversational editorial storytelling, community prompt, 2-4 relevant hashtags, clear CTA.",
    linkedin:
      "Insight-led editorial opening, structured value points, authoritative tone, 3-5 niche hashtags.",
    x: "Punchy single post under 260 characters (or concise 3-part numbered thread if format is 'thread'), 1-2 hashtags.",
  };

  const formatGuidance: Record<ContentFormat, string> = {
    post: "Standard single-feed post with hook, core insight, and CTA.",
    carousel: "Slide-by-slide outline (Slide 1 Cover Hook, Slides 2-4 Core Points, Final Slide CTA).",
    reel_script:
      "Structured short-form video script with [HOOK 0-3s], [SCENES & VISUALS], [VOICEOVER], [ON-SCREEN TEXT], and [CTA].",
    thread: "Numbered sequential posts (1/, 2/, 3/...) where each post stands sharply on its own.",
    article_teaser:
      "Editorial summary opening, 3 crisp bullet takeaways, and reader invitation to explore further.",
  };

  const verifiedFacts = (input.business.brandFacts || [])
    .filter((f) => f.verified !== false)
    .map((f) => `[${f.category}] ${f.statement}`);

  return JSON.stringify(
    {
      task: `Generate ${count} genuinely distinct social media post variant(s) with different angles and hooks.`,
      businessProfile: {
        name: input.business.name,
        description: input.business.description,
        industry: input.business.industry,
        website: input.business.website || "Not specified",
        productsAndServices: input.business.productsAndServices,
        verifiedBrandFacts: verifiedFacts,
        restrictedClaims: input.business.restrictedClaims || [],
        defaultAudience: input.business.targetAudience,
        brandVoice: input.business.brandVoice,
        brandKeywords: input.business.brandKeywords,
        socialGoals: input.business.socialGoals,
      },
      brief: {
        topic: input.topic,
        objective: input.objective,
        targetAudience: input.targetAudience || input.business.targetAudience,
        tone: input.tone,
        platform: input.platform,
        platformGuidance: platformGuidance[input.platform],
        contentFormat: input.contentFormat,
        formatGuidance: formatGuidance[input.contentFormat],
        language: input.language || input.business.preferredLanguage || "English",
        ctaPreference: input.ctaPreference || "Invite thoughtful engagement or visit link",
        keywords: input.keywords || [],
      },
      requiredOutputFormat: {
        variants: [
          {
            title: "Short internal title for library",
            caption: "Platform-ready post caption in the requested language and format",
            hashtags: ["#tag1", "#tag2"],
            cta: "Clear call to action",
            headline: "Attention-grabbing hook or headline",
            contentAngle: "Distinct strategic angle of this variant",
            summary: "1-sentence summary",
            suggestedTime: "e.g. Tuesday 09:30 AM local time",
            aiRationale: "Why this structure and angle fit the objective and audience",
            factualClaims: [
              {
                claim: "Exact factual statement used",
                source: "business_profile | user_input | unverified",
                warning: "Optional warning if unverified",
              },
            ],
          },
        ],
      },
    },
    null,
    2
  );
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeoutAndRetry(
  url: string,
  init: RequestInit,
  providerLabel: string
): Promise<Response> {
  const maxAttempts = 1 + env.AI_MAX_RETRIES;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(env.AI_REQUEST_TIMEOUT_MS),
      });

      if (
        (response.status === 429 || response.status >= 500) &&
        attempt < maxAttempts
      ) {
        const backoffMs = 800 * 2 ** (attempt - 1);
        logger.warn(
          { provider: providerLabel, status: response.status, attempt, backoffMs },
          "Transient AI provider status; retrying"
        );
        await sleep(backoffMs);
        continue;
      }
      return response;
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) {
        const backoffMs = 800 * 2 ** (attempt - 1);
        logger.warn(
          { provider: providerLabel, err: err instanceof Error ? err.message : String(err), attempt },
          "AI provider network/timeout error; retrying"
        );
        await sleep(backoffMs);
        continue;
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error(`${providerLabel} request failed`);
}

function estimateCostUsd(
  model: string,
  promptTokens?: number,
  completionTokens?: number
): number | undefined {
  if (promptTokens === undefined && completionTokens === undefined) return undefined;
  const p = promptTokens || 0;
  const c = completionTokens || 0;
  // Approximate per-1M token public rates for telemetry estimation
  const rates = model.includes("gpt-4o-mini")
    ? { inPerM: 0.15, outPerM: 0.6 }
    : { inPerM: 0.1, outPerM: 0.4 };
  const cost = (p / 1_000_000) * rates.inPerM + (c / 1_000_000) * rates.outPerM;
  return Number(cost.toFixed(6));
}

async function callOpenAI(
  input: GenerateContentInput,
  count: number
): Promise<{ variants: GeneratedVariant[]; usage?: TokenUsageMeta }> {
  const response = await fetchWithTimeoutAndRetry(
    "https://api.openai.com/v1/chat/completions",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: env.OPENAI_MODEL,
        temperature: 0.7,
        max_tokens: 4096,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: buildSystemPrompt() },
          { role: "user", content: buildUserPrompt(input, count) },
        ],
      }),
    },
    "openai"
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`OpenAI API error (${response.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
  };
  const rawContent = data.choices?.[0]?.message?.content;
  if (!rawContent) {
    throw new Error("OpenAI returned empty content");
  }

  const cleaned = rawContent.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  const parsedJson = JSON.parse(cleaned) as unknown;
  const variants = aiBatchResponseSchema.parse(parsedJson).variants;
  const usage: TokenUsageMeta | undefined = data.usage
    ? {
        promptTokens: data.usage.prompt_tokens,
        completionTokens: data.usage.completion_tokens,
        totalTokens: data.usage.total_tokens,
        estimatedCostUsd: estimateCostUsd(
          env.OPENAI_MODEL,
          data.usage.prompt_tokens,
          data.usage.completion_tokens
        ),
      }
    : undefined;

  return { variants, usage };
}

async function callGemini(
  input: GenerateContentInput,
  count: number
): Promise<{ variants: GeneratedVariant[]; usage?: TokenUsageMeta }> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    env.GEMINI_MODEL
  )}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;

  const response = await fetchWithTimeoutAndRetry(
    endpoint,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: buildSystemPrompt() }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: buildUserPrompt(input, count) }],
          },
        ],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 4096,
          responseMimeType: "application/json",
        },
      }),
    },
    "gemini"
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini API error (${response.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
      totalTokenCount?: number;
    };
  };

  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error("Gemini returned empty content");
  }

  const cleaned = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  const parsedJson = JSON.parse(cleaned) as unknown;
  const variants = aiBatchResponseSchema.parse(parsedJson).variants;
  const usage: TokenUsageMeta | undefined = data.usageMetadata
    ? {
        promptTokens: data.usageMetadata.promptTokenCount,
        completionTokens: data.usageMetadata.candidatesTokenCount,
        totalTokens: data.usageMetadata.totalTokenCount,
        estimatedCostUsd: estimateCostUsd(
          env.GEMINI_MODEL,
          data.usageMetadata.promptTokenCount,
          data.usageMetadata.candidatesTokenCount
        ),
      }
    : undefined;

  return { variants, usage };
}

function normalizeHashtag(tag: string): string {
  const clean = tag.replace(/[^a-zA-Z0-9_]/g, "");
  return clean ? `#${clean}` : "";
}

function buildGroundedFallbackVariants(
  input: GenerateContentInput,
  count: number
): GeneratedVariant[] {
  const { business, topic, objective, tone, platform, contentFormat, ctaPreference, keywords } =
    input;
  const audience = input.targetAudience || business.targetAudience;
  const primaryOffer = business.productsAndServices[0] || business.industry;
  const verifiedFact = business.brandFacts?.find((f) => f.verified !== false)?.statement;
  const cta =
    ctaPreference?.trim() ||
    (business.website
      ? `Explore how ${business.name} approaches this at ${business.website}`
      : `Share your perspective with the ${business.name} team below.`);

  const rawTags = [
    ...(keywords || []),
    ...(business.brandKeywords || []),
    business.industry,
    platform === "linkedin" ? "Leadership" : "BehindTheBrand",
  ];
  const hashtags = Array.from(
    new Set(rawTags.map(normalizeHashtag).filter(Boolean))
  ).slice(0, platform === "x" ? 2 : platform === "instagram" ? 6 : 4);

  const angleTemplates = [
    {
      name: "Editorial Perspective",
      hook: `Why ${topic} matters right now for ${audience}`,
      lead:
        tone === "witty"
          ? `Most teams overcomplicate ${topic}. At ${business.name}, we prefer clarity over noise.`
          : `At ${business.name}, our work across ${primaryOffer} shows one consistent lesson around ${topic}.`,
      suggestedTime: "Tuesday 09:30 AM",
    },
    {
      name: "Practical Breakdown",
      hook: `A clearer way to approach ${topic}`,
      lead: `Built for ${audience}, ${business.name} focuses on ${business.description.slice(0, 140)}`,
      suggestedTime: "Thursday 11:00 AM",
    },
    {
      name: "Community Conversation",
      hook: `What is shifting in ${business.industry} around ${topic}?`,
      lead: `We are exploring ${topic} with our community of ${audience} as part of our focus on ${primaryOffer}.`,
      suggestedTime: "Wednesday 02:15 PM",
    },
  ];

  const objectiveLabel = objective.replace(/_/g, " ");
  const langNotice =
    input.language && input.language.toLowerCase() !== "english"
      ? `[Localize into ${input.language} before approval — local fallback synthesizer outputs structured English template]\n\n`
      : "";

  return angleTemplates.slice(0, count).map((tpl, idx) => {
    let caption = "";
    if (contentFormat === "reel_script") {
      caption = [
        `${langNotice}[HOOK 0-3s] ${tpl.hook}`,
        "",
        `[VISUAL] Close-up of ${primaryOffer} in context for ${audience}.`,
        `[VOICEOVER] ${tpl.lead}`,
        verifiedFact ? `[PROOF POINT] ${verifiedFact}` : `[BRAND CONTEXT] Crafted in our ${business.brandVoice} voice.`,
        `[ON-SCREEN TEXT] ${topic}`,
        `[CTA] ${cta}`,
      ].join("\n");
    } else if (contentFormat === "carousel") {
      caption = [
        `${langNotice}Slide 1: ${tpl.hook}`,
        `Slide 2: Why ${topic} matters for ${audience}`,
        `Slide 3: How ${business.name} applies ${primaryOffer}`,
        verifiedFact ? `Slide 4: Verified detail — ${verifiedFact}` : `Slide 4: Key focus — ${objectiveLabel}`,
        `Slide 5: ${cta}`,
      ].join("\n\n");
    } else if (contentFormat === "article_teaser") {
      caption = [
        `${langNotice}${tpl.hook}`,
        "",
        tpl.lead,
        "",
        `Key takeaways:`,
        `• Topic focus: ${topic}`,
        `• Built around: ${primaryOffer}`,
        verifiedFact ? `• Verified note: ${verifiedFact}` : `• Audience: ${audience}`,
        "",
        cta,
      ].join("\n");
    } else if (platform === "x") {
      const base = `${tpl.hook} — ${business.name} (${primaryOffer}): ${topic}. ${cta}`;
      caption =
        contentFormat === "thread"
          ? `${langNotice}1/ ${tpl.hook}\n\n2/ ${tpl.lead}\n\n3/ ${cta}`
          : `${langNotice}${base}`.slice(0, 260);
    } else if (platform === "linkedin") {
      caption = [
        `${langNotice}${tpl.hook}`,
        "",
        tpl.lead,
        "",
        `Key focus for ${audience}:`,
        `• Topic: ${topic}`,
        `• Brand capability: ${primaryOffer}`,
        `• Voice & intent: ${tone} storytelling aligned with ${objectiveLabel}`,
        "",
        cta,
      ].join("\n");
    } else if (platform === "instagram") {
      caption = [
        `${langNotice}${tpl.hook}.`,
        "",
        tpl.lead,
        "",
        `Crafted in our ${business.brandVoice} voice for ${audience}.`,
        "",
        cta,
      ].join("\n");
    } else {
      caption = [
        `${langNotice}${tpl.hook}`,
        "",
        `${tpl.lead} We'd love to hear how ${audience} are navigating ${topic} this quarter.`,
        "",
        cta,
      ].join("\n");
    }

    const claims: IFactualClaim[] = [
      {
        claim: `${business.name} operates in ${business.industry} offering ${primaryOffer}.`,
        source: "business_profile",
      },
      {
        claim: `Campaign topic focuses on "${topic}" for ${audience}.`,
        source: "user_input",
      },
    ];

    if (verifiedFact) {
      claims.push({
        claim: verifiedFact,
        source: "business_profile",
      });
    }

    if (business.website) {
      claims.push({
        claim: `${business.name} (${business.website})`,
        source: "business_profile",
      });
    }

    return {
      title: `${topic.slice(0, 54)} — ${tpl.name} #${idx + 1}`,
      caption,
      hashtags,
      cta,
      headline: tpl.hook,
      contentAngle: `${tpl.name} (${objectiveLabel})`,
      summary: `${platform.toUpperCase()} ${contentFormat.replace("_", " ")} highlighting ${topic} for ${audience}.`,
      suggestedTime: tpl.suggestedTime,
      aiRationale: `Structured for ${platform} (${contentFormat}) using a ${tone} voice to serve ${objectiveLabel}. Grounded exclusively in ${business.name}'s verified business profile without inventing claims or metrics.`,
      factualClaims: claims,
    };
  });
}

export async function generateStructuredContent(
  input: GenerateContentInput
): Promise<GenerateContentResult> {
  const count = Math.min(Math.max(input.alternateCount ?? 1, 1), 3);

  const canUseOpenAI = env.AI_PROVIDER === "openai" && Boolean(env.OPENAI_API_KEY);
  const canUseGemini = env.AI_PROVIDER === "gemini" && Boolean(env.GEMINI_API_KEY);

  let rawVariants: GeneratedVariant[] | null = null;
  let provider = "grounded-studio-synthesizer";
  let model = "postora-editorial-v1";
  let isFallback = false;
  let usage: TokenUsageMeta | undefined;
  let providerError: string | undefined;

  if (canUseOpenAI) {
    try {
      const res = await callOpenAI(input, count);
      rawVariants = res.variants;
      usage = res.usage;
      provider = "openai";
      model = env.OPENAI_MODEL;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "OpenAI generation failed";
      providerError = msg;
      logger.warn({ err: msg }, "OpenAI generation failed");
      if (!env.AI_ALLOW_STRUCTURED_FALLBACK) {
        throw new AppError(502, "AI_PROVIDER_ERROR", `Failed to generate content via OpenAI: ${msg}`);
      }
    }
  } else if (canUseGemini) {
    try {
      const res = await callGemini(input, count);
      rawVariants = res.variants;
      usage = res.usage;
      provider = "gemini";
      model = env.GEMINI_MODEL;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gemini generation failed";
      providerError = msg;
      logger.warn({ err: msg }, "Gemini generation failed");
      if (!env.AI_ALLOW_STRUCTURED_FALLBACK) {
        throw new AppError(502, "AI_PROVIDER_ERROR", `Failed to generate content via Gemini: ${msg}`);
      }
    }
  }

  if (!rawVariants) {
    if (!env.AI_ALLOW_STRUCTURED_FALLBACK) {
      throw new AppError(
        503,
        "AI_NOT_CONFIGURED",
        "No AI provider API key is configured and fallback synthesis is disabled"
      );
    }
    rawVariants = buildGroundedFallbackVariants(input, count);
    isFallback = true;
  }

  const auditedVariants = rawVariants.map((variant) => ({
    ...variant,
    hashtags: variant.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)),
    factualClaims: auditGeneratedClaims(variant, input.business, input.topic),
  }));

  return {
    variants: auditedVariants,
    provider,
    model,
    isFallback,
    usage,
    providerError,
  };
}
