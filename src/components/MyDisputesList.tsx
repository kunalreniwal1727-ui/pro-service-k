import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  type Dispute,
  DISPUTE_STATUS_LABELS,
  DISPUTE_CATEGORIES,
} from "@/lib/types";
import { AlertTriangle, Clock, ShieldCheck, XCircle, FileText } from "lucide-react";

const STATUS_TONE = {
  open: "bg-warning/15 text-warning-foreground border-warning/30",
  under_review: "bg-primary/15 text-primary border-primary/30",
  resolved: "bg-success/15 text-success border-success/30",
  rejected: "bg-muted text-muted-foreground border-border",
} as const;

const STATUS_ICON = {
  open: AlertTriangle,
  under_review: Clock,
  resolved: ShieldCheck,
  rejected: XCircle,
} as const;

export function useMyDisputes(userId: string | undefined) {
  return useQuery({
    queryKey: ["disputes", "mine", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("disputes")
        .select("*")
        .eq("reporter_id", userId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Dispute[];
    },
  });
}

export function MyDisputesList({ userId }: { userId: string }) {
  const { data: disputes = [], isLoading } = useMyDisputes(userId);

  if (isLoading) return <div className="h-32 rounded-lg bg-muted animate-pulse" />;

  if (disputes.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-card p-12 text-center">
        <ShieldCheck className="w-8 h-8 mx-auto text-muted-foreground" />
        <p className="mt-3 font-medium">No reports filed</p>
        <p className="text-sm text-muted-foreground">
          You can report any issue from a booking card.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {disputes.map((d) => {
        const Icon = STATUS_ICON[d.status];
        const cat = DISPUTE_CATEGORIES.find((c) => c.id === d.category)?.label ?? d.category;
        return (
          <div
            key={d.id}
            className="rounded-lg border border-border bg-card/80 backdrop-blur p-5 shadow-soft"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-bold">{cat}</p>
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] uppercase font-bold tracking-normal px-2 py-0.5 rounded-full border ${STATUS_TONE[d.status]}`}
                  >
                    <Icon className="w-3 h-3" />
                    {DISPUTE_STATUS_LABELS[d.status]}
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Filed on {new Date(d.created_at).toLocaleString()}
                </p>
              </div>
              <span className="text-[10px] font-mono text-muted-foreground">
                #{d.id.slice(0, 8)}
              </span>
            </div>

            <p className="text-sm text-foreground/90 mt-3 leading-snug">{d.description}</p>

            {d.evidence_urls.length > 0 && (
              <p className="text-[11px] text-muted-foreground mt-2 flex items-center gap-1">
                <FileText className="w-3 h-3" /> {d.evidence_urls.length} evidence file
                {d.evidence_urls.length > 1 ? "s" : ""}
              </p>
            )}

            {d.admin_notes && (
              <div className="mt-3 rounded-lg bg-primary/5 border border-primary/20 p-3">
                <p className="text-[10px] uppercase font-bold text-primary tracking-normal">
                  Support team note
                </p>
                <p className="text-sm mt-1">{d.admin_notes}</p>
              </div>
            )}
            {d.resolution && (
              <div className="mt-2 rounded-lg bg-success/5 border border-success/20 p-3">
                <p className="text-[10px] uppercase font-bold text-success tracking-normal">
                  Resolution
                </p>
                <p className="text-sm mt-1">{d.resolution}</p>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
