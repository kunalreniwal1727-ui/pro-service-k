import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  type Dispute,
  type DisputeStatus,
  DISPUTE_STATUS_LABELS,
  DISPUTE_CATEGORIES,
} from "@/lib/types";
import { AlertTriangle, ShieldCheck, Clock, XCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { AdminSupport } from "@/components/AdminSupport";

export const Route = createFileRoute("/_authenticated/admin/disputes")({
  component: AdminSupport,
  head: () => ({
    meta: [
      { title: "Booking Support | ProService Admin" },
      { name: "description", content: "Review booking support cases, customer updates, and protection settings in the ProService owner portal." },
      { property: "og:title", content: "Booking Support | ProService Admin" },
      { property: "og:description", content: "Review booking support cases, customer updates, and protection settings in the ProService owner portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const STATUS_TONE: Record<DisputeStatus, string> = {
  open: "bg-warning/15 text-warning-foreground border-warning/30",
  under_review: "bg-primary/15 text-primary border-primary/30",
  awaiting_customer_response: "bg-warning/15 text-warning-foreground border-warning/30",
  resolved: "bg-success/15 text-success border-success/30",
  closed: "bg-muted text-muted-foreground border-border",
  rejected: "bg-secondary text-muted-foreground border-border",
};

const STATUS_ICON = {
  open: AlertTriangle,
  under_review: Clock,
  awaiting_customer_response: Clock,
  resolved: ShieldCheck,
  closed: XCircle,
  rejected: XCircle,
} as const;

function AdminDisputes() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<DisputeStatus | "all">("all");

  const { data: disputes = [], isLoading } = useQuery({
    queryKey: ["disputes", "admin"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("disputes")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Dispute[];
    },
  });

  const filtered = filter === "all" ? disputes : disputes.filter((d) => d.status === filter);

  const updateStatus = async (id: string, status: DisputeStatus, extras: Partial<Dispute> = {}) => {
    const patch: {
      status: DisputeStatus;
      admin_notes?: string | null;
      resolution?: string | null;
      resolved_at?: string | null;
    } = { status, admin_notes: extras.admin_notes ?? null, resolution: extras.resolution ?? null };
    if (status === "resolved" || status === "rejected")
      patch.resolved_at = new Date().toISOString();
    const { error } = await supabase.from("disputes").update(patch).eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Dispute updated");
    qc.invalidateQueries({ queryKey: ["disputes"] });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Reports & Disputes</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Review and resolve trust & safety reports from the community.
        </p>
      </div>

      <div className="flex gap-2 flex-wrap">
        {(["all", "open", "under_review", "resolved", "rejected"] as const).map((s) => (
          <Button variant="ghost"
            key={s}
            onClick={() => setFilter(s)}
            className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition ${
              filter === s
                ? "bg-primary text-foreground border-primary"
                : "border-border bg-secondary hover:bg-secondary text-muted-foreground"
            }`}
          >
            {s === "all" ? "All" : DISPUTE_STATUS_LABELS[s]}
            {s !== "all" && (
              <span className="ml-1 opacity-60">
                ({disputes.filter((d) => d.status === s).length})
              </span>
            )}
          </Button>
        ))}
      </div>

      {isLoading ? (
        <div className="h-40 rounded-lg bg-secondary animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-border bg-secondary p-12 text-center text-muted-foreground">
          No disputes match this filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((d) => (
            <DisputeRow key={d.id} dispute={d} onUpdate={updateStatus} />
          ))}
        </div>
      )}
    </div>
  );
}

function DisputeRow({
  dispute,
  onUpdate,
}: {
  dispute: Dispute;
  onUpdate: (id: string, status: DisputeStatus, extras?: Partial<Dispute>) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState(dispute.admin_notes ?? "");
  const [resolution, setResolution] = useState(dispute.resolution ?? "");
  const [busy, setBusy] = useState(false);

  const Icon = STATUS_ICON[dispute.status];
  const cat = DISPUTE_CATEGORIES.find((c) => c.id === dispute.category)?.label ?? dispute.category;

  const act = async (status: DisputeStatus) => {
    setBusy(true);
    await onUpdate(dispute.id, status, {
      admin_notes: notes.trim() || null,
      resolution: resolution.trim() || null,
    });
    setBusy(false);
  };

  return (
    <div className="rounded-lg border border-border bg-surface p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-foreground">{cat}</span>
            <span
              className={`inline-flex items-center gap-1 text-[10px] uppercase font-bold tracking-normal px-2 py-0.5 rounded-full border ${STATUS_TONE[dispute.status]}`}
            >
              <Icon className="w-3 h-3" />
              {DISPUTE_STATUS_LABELS[dispute.status]}
            </span>
            <span className="text-[10px] uppercase font-bold text-muted-foreground">
              {dispute.priority}
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            #{dispute.id.slice(0, 8)} · {new Date(dispute.created_at).toLocaleString()}
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setOpen((o) => !o)}
          className="bg-secondary border-border text-foreground hover:bg-secondary"
        >
          {open ? "Close" : "Manage"}
        </Button>
      </div>

      <p className="text-sm text-muted-foreground mt-3 leading-snug">{dispute.description}</p>

      {dispute.evidence_urls.length > 0 && (
        <p className="text-[11px] text-muted-foreground mt-2">
          {dispute.evidence_urls.length} evidence file(s) attached
        </p>
      )}

      {open && (
        <div className="mt-4 pt-4 border-t border-border space-y-3">
          <div>
            <Label className="text-xs text-muted-foreground">Investigation notes (visible to user)</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="mt-1 bg-secondary border-border text-foreground rounded-lg"
            />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Resolution</Label>
            <Textarea
              value={resolution}
              onChange={(e) => setResolution(e.target.value)}
              rows={2}
              placeholder="e.g. Refund issued, professional warned…"
              className="mt-1 bg-secondary border-border text-foreground rounded-lg"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              onClick={() => act("under_review")}
              disabled={busy}
              className="bg-primary hover:bg-primary text-foreground"
            >
              Mark under review
            </Button>
            <Button
              size="sm"
              onClick={() => act("resolved")}
              disabled={busy}
              className="bg-success hover:bg-success text-foreground"
            >
              {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : null} Resolve
            </Button>
            <Button
              size="sm"
              onClick={() => act("rejected")}
              disabled={busy}
              variant="outline"
              className="bg-secondary border-border text-muted-foreground hover:bg-secondary"
            >
              Reject
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
