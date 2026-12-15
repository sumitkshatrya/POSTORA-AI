import { useEffect, useState } from "react";
import { Building2, Plus, Save, ShieldCheck, Trash2 } from "lucide-react";
import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import type { BrandFact, BusinessProfile } from "@/types";

export function BrandWorkspacePage() {
  const { activeBusiness, businesses, refreshSession, setActiveBusinessId } = useAuth();
  const { toast } = useToast();

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  // Edit active workspace form state
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("");
  const [website, setWebsite] = useState("");
  const [description, setDescription] = useState("");
  const [productsText, setProductsText] = useState("");
  const [targetAudience, setTargetAudience] = useState("");
  const [brandVoice, setBrandVoice] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState("English");
  const [keywordsText, setKeywordsText] = useState("");
  const [goalsText, setGoalsText] = useState("");
  const [restrictedText, setRestrictedText] = useState("");
  const [brandFacts, setBrandFacts] = useState<BrandFact[]>([]);
  const [newFactStatement, setNewFactStatement] = useState("");
  const [newFactCategory, setNewFactCategory] = useState("product");

  // New brand modal state
  const [newName, setNewName] = useState("");
  const [newIndustry, setNewIndustry] = useState("");
  const [newWebsite, setNewWebsite] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newAudience, setNewAudience] = useState("");
  const [newVoice, setNewVoice] = useState("Editorial, clear, and authentic");

  useEffect(() => {
    if (!activeBusiness) return;
    setName(activeBusiness.name);
    setIndustry(activeBusiness.industry);
    setWebsite(activeBusiness.website || "");
    setDescription(activeBusiness.description);
    setProductsText(activeBusiness.productsAndServices.join(", "));
    setTargetAudience(activeBusiness.targetAudience);
    setBrandVoice(activeBusiness.brandVoice);
    setPreferredLanguage(activeBusiness.preferredLanguage);
    setKeywordsText(activeBusiness.brandKeywords.join(", "));
    setGoalsText(activeBusiness.socialGoals.join("\n"));
    setRestrictedText((activeBusiness.restrictedClaims || []).join("\n"));
    setBrandFacts(activeBusiness.brandFacts || []);
  }, [activeBusiness]);

  const splitList = (raw: string) =>
    raw
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);

  const handleAddFact = () => {
    const trimmed = newFactStatement.trim();
    if (trimmed.length < 3) {
      toast({
        title: "Enter a factual statement",
        description: "Brand facts must be at least 3 characters long.",
        variant: "error",
      });
      return;
    }
    setBrandFacts((prev) => [
      ...prev,
      {
        statement: trimmed,
        category: newFactCategory.trim() || "general",
        verified: true,
      },
    ]);
    setNewFactStatement("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusiness) return;
    setSaving(true);
    try {
      await apiRequest<{ business: BusinessProfile }>(`/business/${activeBusiness._id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name,
          industry,
          website,
          description,
          productsAndServices: splitList(productsText),
          brandFacts,
          restrictedClaims: splitList(restrictedText),
          targetAudience,
          brandVoice,
          preferredLanguage,
          brandKeywords: splitList(keywordsText),
          socialGoals: splitList(goalsText),
        }),
      });
      await refreshSession();
      toast({ title: "Brand profile & facts saved", variant: "success" });
    } catch (err) {
      toast({
        title: "Save failed",
        description: err instanceof Error ? err.message : "Could not update brand",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateNew = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ business: BusinessProfile }>("/business", {
        method: "POST",
        body: JSON.stringify({
          name: newName,
          industry: newIndustry,
          website: newWebsite,
          description: newDescription,
          targetAudience: newAudience,
          brandVoice: newVoice,
          preferredLanguage: "English",
        }),
      });
      await refreshSession();
      setActiveBusinessId(res.business._id);
      setCreateOpen(false);
      setNewName("");
      setNewIndustry("");
      setNewWebsite("");
      setNewDescription("");
      setNewAudience("");
      toast({ title: `Created "${res.business.name}"`, variant: "success" });
    } catch (err) {
      toast({
        title: "Could not create workspace",
        description: err instanceof Error ? err.message : "Validation error",
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteWorkspace = async () => {
    if (!activeBusiness) return;
    setDeleting(true);
    try {
      await apiRequest(`/business/${activeBusiness._id}`, { method: "DELETE" });
      setDeleteConfirmOpen(false);
      await refreshSession();
      toast({ title: `Deleted "${activeBusiness.name}"`, variant: "info" });
    } catch (err) {
      toast({
        title: "Delete failed",
        description: err instanceof Error ? err.message : "Could not delete workspace",
        variant: "error",
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Brand Grounding"
        title="Brand Workspace"
        description="Verified brand facts and restricted claims anchor AI generation and protect against fabricated claims."
        actions={
          <div className="flex flex-wrap gap-2">
            {activeBusiness && (
              <Button
                variant="outline"
                onClick={() => setDeleteConfirmOpen(true)}
                className="text-danger hover:text-danger"
              >
                <Trash2 className="h-4 w-4" />
                Delete Workspace
              </Button>
            )}
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              New Brand Workspace
            </Button>
          </div>
        }
      />

      {!activeBusiness ? (
        <EmptyState
          icon={Building2}
          title="No brand workspace yet"
          description="Create your first business profile to power AI Content Studio."
          actionLabel="Create Brand Workspace"
          onAction={() => setCreateOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSave}
            className="lg:col-span-8 min-w-0 rounded-lg border border-border bg-surface p-4 sm:p-6 shadow-editorial space-y-5"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="bw-name">Business Name</Label>
                <Input id="bw-name" value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bw-industry">Industry</Label>
                <Input
                  id="bw-industry"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="bw-website">Website</Label>
                <Input
                  id="bw-website"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://..."
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bw-lang">Preferred Language</Label>
                <Input
                  id="bw-lang"
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="bw-desc">Business Description</Label>
                <span className="text-[11px] font-mono text-muted-foreground tabular-nums">
                  {description.length} / 2000
                </span>
              </div>
              <Textarea
                id="bw-desc"
                rows={4}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bw-products">Products & Services (comma separated)</Label>
              <Textarea
                id="bw-products"
                rows={2}
                value={productsText}
                onChange={(e) => setProductsText(e.target.value)}
              />
            </div>

            {/* Verified Brand Facts */}
            <div className="rounded-md border border-border bg-muted/30 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-success" />
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Verified Brand Facts ({brandFacts.length})
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Approved proof points, certifications, and origin details AI can cite as verified.
                  </p>
                </div>
              </div>

              {brandFacts.length > 0 && (
                <ul className="space-y-2">
                  {brandFacts.map((fact, idx) => (
                    <li
                      key={idx}
                      className="flex items-start justify-between gap-2 rounded border border-border bg-surface px-3 py-2 text-xs"
                    >
                      <div className="min-w-0 break-words">
                        <span className="inline-block rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono uppercase text-muted-foreground mr-2">
                          {fact.category}
                        </span>
                        <span className="text-foreground">{fact.statement}</span>
                      </div>
                      <button
                        type="button"
                        aria-label="Remove brand fact"
                        onClick={() =>
                          setBrandFacts((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-muted-foreground hover:text-danger shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <Input
                  className="sm:col-span-3"
                  value={newFactCategory}
                  onChange={(e) => setNewFactCategory(e.target.value)}
                  placeholder="Category (e.g. origin)"
                />
                <Input
                  className="sm:col-span-6"
                  value={newFactStatement}
                  onChange={(e) => setNewFactStatement(e.target.value)}
                  placeholder="Add a verified fact (e.g., Formulated in Brooklyn in small batches)"
                />
                <Button
                  type="button"
                  variant="outline"
                  className="sm:col-span-3"
                  onClick={handleAddFact}
                >
                  Add Fact
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bw-restricted">
                Restricted Claims (one per line or comma separated — flagged High Risk if used)
              </Label>
              <Textarea
                id="bw-restricted"
                rows={2}
                value={restrictedText}
                onChange={(e) => setRestrictedText(e.target.value)}
                placeholder="e.g., clinically proven, 100% cure, overnight miracle"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="bw-audience">Target Audience</Label>
                  <span className="text-[11px] font-mono text-muted-foreground tabular-nums">
                    {targetAudience.length} / 500
                  </span>
                </div>
                <Textarea
                  id="bw-audience"
                  rows={3}
                  maxLength={500}
                  value={targetAudience}
                  onChange={(e) => setTargetAudience(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bw-voice">Brand Voice</Label>
                <Textarea
                  id="bw-voice"
                  rows={3}
                  maxLength={300}
                  value={brandVoice}
                  onChange={(e) => setBrandVoice(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bw-keywords">Brand Keywords (comma separated)</Label>
              <Input
                id="bw-keywords"
                value={keywordsText}
                onChange={(e) => setKeywordsText(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bw-goals">Social Media Goals (one per line)</Label>
              <Textarea
                id="bw-goals"
                rows={3}
                value={goalsText}
                onChange={(e) => setGoalsText(e.target.value)}
              />
            </div>

            <div className="flex justify-end pt-2 border-t border-border">
              <Button type="submit" disabled={saving}>
                <Save className="h-4 w-4" />
                {saving ? "Saving..." : "Save Brand Profile"}
              </Button>
            </div>
          </form>

          <aside className="lg:col-span-4 min-w-0 space-y-4">
            <div className="rounded-lg border border-border bg-surface p-5 shadow-editorial space-y-3">
              <h2 className="text-sm font-bold text-foreground">
                Your Workspaces ({businesses.length})
              </h2>
              <ul className="space-y-2">
                {businesses.map((b) => (
                  <li key={b._id}>
                    <button
                      type="button"
                      onClick={() => setActiveBusinessId(b._id)}
                      className={`w-full text-left rounded-md border px-3 py-2.5 transition-colors ${
                        b._id === activeBusiness._id
                          ? "border-accent bg-accent-soft/50"
                          : "border-border hover:bg-muted"
                      }`}
                    >
                      <p className="text-xs font-bold text-foreground">{b.name}</p>
                      <p className="text-[11px] text-muted-foreground">{b.industry}</p>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Brand Workspace</DialogTitle>
            <DialogDescription>
              Each brand maintains its own voice, library, approvals, and social accounts.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateNew} className="space-y-3">
            <div className="space-y-1">
              <Label>Business Name *</Label>
              <Input value={newName} onChange={(e) => setNewName(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label>Industry *</Label>
              <Input value={newIndustry} onChange={(e) => setNewIndustry(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label>Website</Label>
              <Input value={newWebsite} onChange={(e) => setNewWebsite(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Business Description *</Label>
              <Textarea
                rows={3}
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Target Audience *</Label>
              <Input value={newAudience} onChange={(e) => setNewAudience(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label>Brand Voice *</Label>
              <Input value={newVoice} onChange={(e) => setNewVoice(e.target.value)} required />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Creating..." : "Create Workspace"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmationDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title="Delete brand workspace permanently?"
        description={`"${activeBusiness?.name}" and all of its posts, approval history, media records, and scheduled jobs will be removed permanently.`}
        confirmLabel="Delete Workspace"
        variant="danger"
        isPending={deleting}
        onConfirm={() => void handleDeleteWorkspace()}
      />
    </div>
  );
}
