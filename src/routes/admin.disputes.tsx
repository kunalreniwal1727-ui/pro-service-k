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

export const Route = createFileRoute("/admin/disputes")({
  component: AdminDisputes,
  head: () => ({
    meta: [
      { title: "Dispute Management | ProService Admin" },
      { name: "description", content: "Review customer reports and manage dispute resolutions in the ProService owner portal." },
      { property: "og:title", content: "Dispute Management | ProService Admin" },
      { property: "og:description", content: "Review customer reports and manage dispute resolutions in the ProService owner portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const STATUS_TONE: Record<DisputeStatus, string> = {
  open: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  under_review: "bg-blue-500/15 text-blue-300 border-blue-500/30",
  resolved: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  rejected: "bg-white/10 text-white/60 border-white/10",
};

const STATUS_ICON = {
  open: AlertTriangle,
  under_review: Clock,
  resolved: ShieldCheck,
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
        <p className="text-sm text-white/50 mt-1">
          Review and resolve trust & safety reports from the community.
        </p>
      </div>

      <div className="flex gap-2 flex-wrap">
        {(["all", "open", "under_review", "resolved", "rejected"] as const).map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition ${
              filter === s
                ? "bg-violet-500 text-white border-violet-500"
                : "border-white/10 bg-white/5 hover:bg-white/10 text-white/70"
            }`}
          >
            {s === "all" ? "All" : DISPUTE_STATUS_LABELS[s]}
            {s !== "all" && (
              <span className="ml-1 opacity-60">
                ({disputes.filter((d) => d.status === s).length})
              </span>
            )}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="h-40 rounded-2xl bg-white/5 animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/5 p-12 text-center text-white/60">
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
    <div className="rounded-2xl border border-white/10 bg-[#101019] p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-white">{cat}</span>
            <span
              className={`inline-flex items-center gap-1 text-[10px] uppercase font-bold tracking-wide px-2 py-0.5 rounded-full border ${STATUS_TONE[dispute.status]}`}
            >
              <Icon className="w-3 h-3" />
              {DISPUTE_STATUS_LABELS[dispute.status]}
            </span>
            <span className="text-[10px] uppercase font-bold text-white/50">
              {dispute.priority}
            </span>
          </div>
          <p className="text-[11px] text-white/40 mt-1">
            #{dispute.id.slice(0, 8)} · {new Date(dispute.created_at).toLocaleString()}
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setOpen((o) => !o)}
          className="bg-white/5 border-white/10 text-white hover:bg-white/10"
        >
          {open ? "Close" : "Manage"}
        </Button>
      </div>

      <p className="text-sm text-white/80 mt-3 leading-snug">{dispute.description}</p>

      {dispute.evidence_urls.length > 0 && (
        <p className="text-[11px] text-white/50 mt-2">
          {dispute.evidence_urls.length} evidence file(s) attached
        </p>
      )}

      {open && (
        <div className="mt-4 pt-4 border-t border-white/10 space-y-3">
          <div>
            <Label className="text-xs text-white/60">Investigation notes (visible to user)</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="mt-1 bg-white/5 border-white/10 text-white rounded-xl"
            />
          </div>
          <div>
            <Label className="text-xs text-white/60">Resolution</Label>
            <Textarea
              value={resolution}
              onChange={(e) => setResolution(e.target.value)}
              rows={2}
              placeholder="e.g. Refund issued, professional warned…"
              className="mt-1 bg-white/5 border-white/10 text-white rounded-xl"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              onClick={() => act("under_review")}
              disabled={busy}
              className="bg-blue-500 hover:bg-blue-600 text-white"
            >
              Mark under review
            </Button>
            <Button
              size="sm"
              onClick={() => act("resolved")}
              disabled={busy}
              className="bg-emerald-500 hover:bg-emerald-600 text-white"
            >
              {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : null} Resolve
            </Button>
            <Button
              size="sm"
              onClick={() => act("rejected")}
              disabled={busy}
              variant="outline"
              className="bg-white/5 border-white/10 text-white/80 hover:bg-white/10"
            >
              Reject
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
