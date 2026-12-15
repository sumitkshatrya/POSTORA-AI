import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Layers,
  Lock,
  Menu,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import { PostoraLogo } from "@/components/brand/PostoraLogo";
import { PlatformPreview } from "@/components/shared/PlatformPreview";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/context/ThemeContext";
import type { SocialPlatform } from "@/types";

const HERO_SAMPLES: Record<
  SocialPlatform,
  { headline: string; caption: string; cta: string; hashtags: string[]; angle: string }
> = {
  linkedin: {
    headline: "Why refillable ceramic objects belong in modern hospitality.",
    caption:
      "Why refillable ceramic objects belong in modern hospitality.\n\nGuest experience lives in quiet tactile details. Vespera Atelier pairs small-batch botanical cleansers with stoneware vessels built to stay on the counter—replacing single-use plastics without compromising craft.",
    cta: "Request a hospitality stockist brief",
    hashtags: ["#HospitalityDesign", "#BotanicalCraft", "#RefillableRitual"],
    angle: "B2B Editorial Authority",
  },
  instagram: {
    headline: "Notes of cedarwood, neroli, and warm stoneware.",
    caption:
      "Notes of cedarwood, neroli, and warm stoneware.\n\nCrafted in small batches in Brooklyn for unhurried daily rituals. Refill once, keep the vessel for years.",
    cta: "Explore the Ceramic Refill System",
    hashtags: ["#BotanicalDesign", "#SmallBatch", "#TactileCare", "#Refillable"],
    angle: "Sensory Brand Storytelling",
  },
  facebook: {
    headline: "How does your evening care ritual shift with cooler weather?",
    caption:
      "How does your evening care ritual shift with cooler weather?\n\nOur Cold-Pressed Sea Buckthorn Barrier Balm was formulated for dry studio hands and wind-chapped skin—minimal botanicals, transparent sourcing.",
    cta: "Read the ingredient notes",
    hashtags: ["#SmallBatch", "#CleanBotanicals"],
    angle: "Community Conversation",
  },
  x: {
    headline: "Three principles behind refillable apothecary design.",
    caption:
      "1/ Three principles behind Vespera Atelier objects:\n\n2/ Keep daily formulas transparent and small-batch.\n\n3/ Build stoneware vessels meant to stay on the sink—never enter recycling.",
    cta: "vespera-atelier.example.com",
    hashtags: ["#RefillableDesign", "#BotanicalCraft"],
    angle: "Concise Founder Thread",
  },
};

const FAQS = [
  {
    q: "Does Postora AI invent product discounts, statistics, or testimonials?",
    a: "Never. Every generation prompt is grounded strictly in your saved Business Profile and your brief. Our post-generation audit flags any unverified claims or superlatives for human review before approval.",
  },
  {
    q: "Can a draft or rejected post accidentally publish?",
    a: "No. Postora enforces a strict governance gate at both the API and BullMQ worker layers. Rejected posts are blocked, and editing an approved post automatically invalidates the prior approval and resets it to draft.",
  },
  {
    q: "How does multi-platform publishing work without official Meta OAuth keys?",
    a: "When official Meta Graph API credentials are configured, Postora publishes through the live Graph API. Without live keys, our clearly labelled Sandbox Publishers simulate realistic provider responses and failure retries without claiming a real social post was sent.",
  },
  {
    q: "Can agencies manage multiple brands from one account?",
    a: "Yes. You can create isolated Brand Workspaces, switch between them from the top bar, and keep each brand's voice, content library, approvals, and publishing history cleanly separated.",
  },
];

export function LandingPage() {
  const [previewPlatform, setPreviewPlatform] = useState<SocialPlatform>("linkedin");
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const reducedMotion = useReducedMotion();
  const sample = HERO_SAMPLES[previewPlatform];

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" aria-label="Postora AI Home">
            <PostoraLogo size="md" />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-muted-foreground">
            <a href="#workflow" className="hover:text-foreground transition-colors">
              Workflow
            </a>
            <a href="#studio-preview" className="hover:text-foreground transition-colors">
              Studio
            </a>
            <a href="#pricing" className="hover:text-foreground transition-colors">
              Pricing
            </a>
            <a href="#faq" className="hover:text-foreground transition-colors">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-surface text-foreground hover:bg-muted"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
              <Link to="/login">Sign in</Link>
            </Button>
            <Button size="sm" asChild className="hidden sm:inline-flex">
              <Link to="/signup">
                Start creating <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              className="md:hidden flex h-9 w-9 items-center justify-center rounded-md border border-border bg-surface text-foreground hover:bg-muted"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-border bg-surface px-4 py-4 space-y-3">
            <nav className="flex flex-col gap-2.5 text-sm font-medium text-foreground">
              <a href="#workflow" onClick={() => setMobileMenuOpen(false)}>
                Workflow
              </a>
              <a href="#studio-preview" onClick={() => setMobileMenuOpen(false)}>
                Studio
              </a>
              <a href="#pricing" onClick={() => setMobileMenuOpen(false)}>
                Pricing
              </a>
              <a href="#faq" onClick={() => setMobileMenuOpen(false)}>
                FAQ
              </a>
            </nav>
            <div className="flex gap-2 pt-2 border-t border-border">
              <Button variant="outline" size="sm" asChild className="flex-1">
                <Link to="/login" onClick={() => setMobileMenuOpen(false)}>
                  Sign in
                </Link>
              </Button>
              <Button size="sm" asChild className="flex-1">
                <Link to="/signup" onClick={() => setMobileMenuOpen(false)}>
                  Start creating
                </Link>
              </Button>
            </div>
          </div>
        )}
      </header>

      {/* Editorial Hero */}
      <section className="relative overflow-hidden border-b border-border">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-center">
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="lg:col-span-6 space-y-6"
            >
              <div className="inline-flex items-center gap-2 rounded-sm border border-border bg-surface px-3 py-1 text-xs font-semibold text-foreground shadow-sm">
                <span className="h-2 w-2 rounded-full bg-accent" />
                POSTORA — THE CREATIVE COMMAND CENTER
              </div>

              <h1 className="font-serif text-3xl leading-[1.1] tracking-tight text-foreground sm:text-5xl lg:text-[58px]">
                Your ideas deserve a better publishing system.
              </h1>

              <p className="text-base sm:text-lg text-muted-foreground leading-relaxed max-w-xl">
                Turn a business profile into grounded, platform-native social content. Route
                every draft through verifiable approvals, schedule across timezones, and
                automate publishing without sacrificing editorial control.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button size="lg" asChild>
                  <Link to="/signup">
                    Start creating <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild>
                  <a href="#studio-preview">Explore the platform</a>
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 pt-4 border-t border-border max-w-lg">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Grounded AI
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Factual claim audit on every draft
                  </p>
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Strict Gate
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Edits invalidate prior approvals
                  </p>
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-foreground">
                    BullMQ Queue
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Idempotent retries & audit logs
                  </p>
                </div>
              </div>
            </motion.div>

            {/* Interactive Product Preview */}
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="lg:col-span-6"
            >
              <div className="rounded-xl border border-border bg-surface shadow-elevated overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/60 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-danger/70" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-brand/80" />
                    <span className="h-2.5 w-2.5 rounded-full bg-success/70" />
                    <span className="ml-2 text-xs font-semibold text-muted-foreground">
                      Studio Preview · Vespera Atelier
                    </span>
                  </div>
                  <StatusBadge status="approved" />
                </div>

                <div className="p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1 rounded-md border border-border bg-muted p-1 max-w-full">
                      {(["linkedin", "instagram", "facebook", "x"] as SocialPlatform[]).map(
                        (plat) => (
                          <button
                            key={plat}
                            type="button"
                            onClick={() => setPreviewPlatform(plat)}
                            className={`rounded-sm px-2.5 py-1 text-xs font-semibold capitalize transition-colors ${
                              previewPlatform === plat
                                ? "bg-surface text-foreground shadow-sm"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {plat === "x" ? "X" : plat}
                          </button>
                        )
                      )}
                    </div>
                    <span className="text-[11px] font-medium text-accent">
                      Angle: {sample.angle}
                    </span>
                  </div>

                  <PlatformPreview
                    platform={previewPlatform}
                    brandName="Vespera Atelier"
                    brandHandle="@vespera.atelier"
                    brandSubtitle="Clean Beauty & Botanical Design"
                    headline={sample.headline}
                    caption={sample.caption}
                    hashtags={sample.hashtags}
                    cta={sample.cta}
                    contentFormat={previewPlatform === "x" ? "thread" : "post"}
                  />
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* How Postora Works */}
      <section id="workflow" className="py-16 sm:py-20 border-b border-border">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-accent">
              How Postora Works
            </p>
            <h2 className="mt-2 font-serif text-3xl sm:text-4xl text-foreground">
              Four disciplined stages from raw brief to live publication.
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                step: "01",
                icon: Layers,
                title: "Brand Foundation",
                desc: "Capture your products, audience, voice, and verified facts once in your Brand Workspace.",
              },
              {
                step: "02",
                icon: Sparkles,
                title: "AI Content Studio",
                desc: "Generate structured, platform-tailored variations with rationale, timing advice, and claim warnings.",
              },
              {
                step: "03",
                icon: ShieldCheck,
                title: "Approval Center",
                desc: "Submit drafts for review. Any post-approval edit automatically resets status to protect brand accuracy.",
              },
              {
                step: "04",
                icon: CalendarDays,
                title: "Queued Publishing",
                desc: "Drag-and-drop calendar scheduling backed by Redis & BullMQ with idempotent job execution.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="rounded-lg border border-border bg-surface p-6 shadow-editorial flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-accent">
                        {item.step}
                      </span>
                      <Icon className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <h3 className="mt-4 text-base font-bold text-foreground">{item.title}</h3>
                    <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Studio & Governance Deep Dive */}
      <section id="studio-preview" className="py-16 sm:py-20 border-b border-border bg-surface/50">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-16">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-accent">
                Editorial Intelligence
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl text-foreground">
                AI that respects your facts—and flags what needs a human eye.
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                Generic AI tools hallucinate 20% discounts and imaginary awards. Postora AI
                grounds every headline, caption, and CTA in your stored Business Profile and
                audits every claim against your verified source facts.
              </p>
              <ul className="space-y-2.5 pt-2 text-sm text-foreground">
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
                  Generate alternate angles and regenerate per platform
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
                  Automatic unverified-claim & superlative detection
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
                  Version snapshots saved on every edit
                </li>
              </ul>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-lg border border-border bg-surface p-5 shadow-editorial space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Approval Gate
                  </span>
                  <Lock className="h-4 w-4 text-accent" />
                </div>
                <p className="text-sm font-bold text-foreground">
                  Zero unapproved publishing
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Only posts matching the currently approved version can enter the BullMQ
                  schedule queue. Rejected posts are locked from scheduling.
                </p>
                <div className="pt-2 flex flex-wrap gap-1.5">
                  <StatusBadge status="draft" />
                  <StatusBadge status="pending_approval" />
                  <StatusBadge status="approved" />
                  <StatusBadge status="scheduled" />
                </div>
              </div>

              <div className="rounded-lg border border-border bg-surface p-5 shadow-editorial space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Publishing Calendar
                  </span>
                  <Clock className="h-4 w-4 text-accent" />
                </div>
                <p className="text-sm font-bold text-foreground">
                  Timezone-aware drag & drop
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Switch across Month, Week, Day, and Agenda views. Reschedule approved posts
                  with automatic queue replacement and past-date protection.
                </p>
                <div className="pt-2 grid grid-cols-1 xs:grid-cols-3 sm:grid-cols-3 gap-1.5 text-[11px] font-mono">
                  <div className="rounded border border-border bg-muted p-2">
                    Tue 09:30
                    <div className="mt-1 h-1.5 w-full rounded bg-accent" />
                  </div>
                  <div className="rounded border border-border bg-muted p-2">
                    Thu 11:00
                    <div className="mt-1 h-1.5 w-full rounded bg-success" />
                  </div>
                  <div className="rounded border border-border bg-muted p-2">
                    Fri 14:15
                    <div className="mt-1 h-1.5 w-full rounded bg-amber-brand" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="py-16 sm:py-20 border-b border-border">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-accent">
              Pricing
            </p>
            <h2 className="mt-2 font-serif text-3xl sm:text-4xl text-foreground">
              Built for solo founders, creative studios, and multi-brand agencies.
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {[
              {
                name: "Starter",
                price: "$29",
                desc: "For founders building a consistent weekly editorial rhythm.",
                features: [
                  "1 Brand Workspace",
                  "AI Content Studio + Claim Guard",
                  "Instagram, Facebook, LinkedIn & X previews",
                  "Approval & Version History",
                ],
                featured: false,
              },
              {
                name: "Studio",
                price: "$79",
                desc: "For growing teams needing strict governance and automated queues.",
                features: [
                  "Up to 5 Brand Workspaces",
                  "Unlimited AI variants & alternate angles",
                  "BullMQ scheduled publishing & retries",
                  "Role-based Approval Center",
                ],
                featured: true,
              },
              {
                name: "Agency",
                price: "$189",
                desc: "For client-service teams managing high-trust publishing pipelines.",
                features: [
                  "Unlimited Brand Workspaces",
                  "Dedicated reviewer workflows",
                  "Complete job logs & audit exports",
                  "Priority API & OAuth onboarding",
                ],
                featured: false,
              },
            ].map((tier) => (
              <div
                key={tier.name}
                className={`rounded-lg border p-6 flex flex-col justify-between ${
                  tier.featured
                    ? "border-accent bg-surface shadow-elevated"
                    : "border-border bg-surface shadow-editorial"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-foreground">{tier.name}</h3>
                    {tier.featured && (
                      <span className="rounded-sm bg-accent-soft px-2 py-0.5 text-[11px] font-bold text-accent">
                        Most Popular
                      </span>
                    )}
                  </div>
                  <p className="mt-3 flex items-baseline gap-1">
                    <span className="text-4xl font-bold tracking-tight tabular-nums">
                      {tier.price}
                    </span>
                    <span className="text-xs text-muted-foreground">/ month</span>
                  </p>
                  <p className="mt-2 text-sm text-muted-foreground">{tier.desc}</p>
                  <ul className="mt-6 space-y-2.5 text-sm">
                    {tier.features.map((f) => (
                      <li key={f} className="flex items-center gap-2">
                        <Check className="h-4 w-4 text-success shrink-0" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Button
                  variant={tier.featured ? "default" : "outline"}
                  className="mt-8 w-full"
                  asChild
                >
                  <Link to={`/signup?plan=${tier.name.toLowerCase()}`}>
                    Get started with {tier.name}
                  </Link>
                </Button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="py-16 sm:py-20 border-b border-border">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-serif text-3xl text-foreground text-center">
            Frequently asked questions
          </h2>
          <div className="mt-8 space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="rounded-lg border border-border bg-surface overflow-hidden"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-bold text-foreground hover:bg-muted/40"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 text-muted-foreground transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-border px-5 py-4 text-sm text-muted-foreground leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-12 bg-surface">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <PostoraLogo size="sm" />
            <p className="mt-2 text-xs text-muted-foreground">
              Postora AI — Create. Approve. Schedule. Publish.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-muted-foreground">
            <Link to="/login" className="hover:text-foreground">
              Demo & Login
            </Link>
            <Link to="/signup" className="hover:text-foreground">
              Create Workspace
            </Link>
            <a href="#pricing" className="hover:text-foreground">
              Pricing
            </a>
            <span>© {new Date().getFullYear()} Postora AI</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
