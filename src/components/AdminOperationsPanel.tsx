import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, AlertTriangle, MapPin, Save, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { CATEGORIES } from "@/lib/types";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { toast } from "sonner";

type QuickConfig = {
  enabled: boolean;
  eligible_categories: string[];
  max_distance_km: number;
  location_freshness_seconds: number;
  presence_freshness_seconds: number;
  max_accuracy_m: number;
};
type QuickAudit = { id: string; actor_id: string; action: string; reason: string; previous_settings: Json; new_settings: Json; created_at: string };
type ChatReport = {
  report_id: string;
  conversation_id: string | null;
  reporter_id: string;
  reported_user_id: string;
  category: string;
  details: string;
  status: string;
  admin_notes: string | null;
  created_at: string;
  message_context: Json;
};

const DEFAULT_CONFIG: QuickConfig = {
  enabled: true,
  eligible_categories: CATEGORIES.map((category) => category.id),
  max_distance_km: 10,
  location_freshness_seconds: 120,
  presence_freshness_seconds: 120,
  max_accuracy_m: 500,
};

function quickConfigFrom(value: Json | null | undefined): QuickConfig {
  if (!value || typeof value !== "object" || Array.isArray(value)) return DEFAULT_CONFIG;
  const record = value as Record<string, unknown>;
  const categories = record["eligible_categories"];
  return {
    enabled: record["enabled"] === true,
    eligible_categories: Array.isArray(categories) ? categories.filter((item): item is string => typeof item === "string") : DEFAULT_CONFIG.eligible_categories,
    max_distance_km: typeof record["max_distance_km"] === "number" ? record["max_distance_km"] : DEFAULT_CONFIG.max_distance_km,
    location_freshness_seconds: typeof record["location_freshness_seconds"] === "number" ? record["location_freshness_seconds"] : DEFAULT_CONFIG.location_freshness_seconds,
    presence_freshness_seconds: typeof record["presence_freshness_seconds"] === "number" ? record["presence_freshness_seconds"] : DEFAULT_CONFIG.presence_freshness_seconds,
    max_accuracy_m: typeof record["max_accuracy_m"] === "number" ? record["max_accuracy_m"] : DEFAULT_CONFIG.max_accuracy_m,
  };
}

export function AdminOperationsPanel() {
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [view, setView] = useState<"quick" | "reports">("quick");
  const settings = useQuery({
    queryKey: ["admin-quick-service-settings"], enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_quick_service_settings");
      if (error) throw error;
      return quickConfigFrom(data);
    },
  });
  const summary = useQuery({
    queryKey: ["admin-quick-service-summary"], enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_admin_quick_service_summary");
      if (error) throw error;
      return data && typeof data === "object" && !Array.isArray(data) ? data as Record<string, unknown> : {};
    },
  });
  const audit = useQuery({
    queryKey: ["admin-quick-service-audit"], enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from("quick_service_audit").select("*").order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      return (data ?? []) as QuickAudit[];
    },
  });
  const reports = useQuery({
    queryKey: ["admin-chat-reports"], enabled: isAdmin && view === "reports",
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_get_chat_reports");
      if (error) throw error;
      return (data ?? []) as ChatReport[];
    },
  });

  if (!isAdmin) return null;

  return (
    <div className="min-w-0 space-y-6">
      <header><h2 className="text-lg font-bold">Service operations & safety</h2><p className="mt-1 max-w-3xl text-sm text-muted-foreground">Owner-only controls for Quick Service eligibility and user-reported chat concerns. Precise live locations are not displayed here.</p></header>
      <div role="tablist" aria-label="Service operations" className="flex flex-wrap gap-1 border-b border-border pb-3">
        <Button role="tab" aria-selected={view === "quick"} variant={view === "quick" ? "secondary" : "ghost"} onClick={() => setView("quick")}><MapPin className="h-4 w-4" />Quick Service</Button>
        <Button role="tab" aria-selected={view === "reports"} variant={view === "reports" ? "secondary" : "ghost"} onClick={() => setView("reports")}><ShieldCheck className="h-4 w-4" />Chat reports</Button>
      </div>
      {view === "quick" ? (
        <div className="space-y-7">
          {summary.isLoading ? <div className="h-24 animate-pulse bg-muted" /> : summary.isError ? <p className="border-y border-border py-4 text-sm text-muted-foreground">Current activity could not be loaded.</p> : (
            <div className="grid grid-cols-2 gap-x-5 sm:grid-cols-4">
              {[["Online professionals", summary.data?.["online_professionals"]], ["Quick Service enabled", summary.data?.["quick_service_professionals"]], ["Sharing location", summary.data?.["sharing_locations"]], ["Active location sessions", summary.data?.["active_tracking_bookings"]]].map(([label, count]) => <div key={String(label)} className="border-b border-border py-4"><p className="text-xs text-muted-foreground">{String(label)}</p><p className="mt-1 text-2xl font-bold">{typeof count === "number" ? count.toLocaleString() : "—"}</p></div>)}
            </div>
          )}
          {settings.isLoading ? <div className="h-48 animate-pulse bg-muted" /> : settings.isError || !settings.data ? <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border py-5"><p className="text-sm text-muted-foreground">Quick Service rules couldn’t be loaded.</p><Button variant="outline" onClick={() => { void settings.refetch(); }}>Try again</Button></div> : (
            <QuickServiceForm settings={settings.data} onSaved={async () => {
              await Promise.all([
                queryClient.invalidateQueries({ queryKey: ["admin-quick-service-settings"] }),
                queryClient.invalidateQueries({ queryKey: ["admin-quick-service-summary"] }),
                queryClient.invalidateQueries({ queryKey: ["admin-quick-service-audit"] }),
              ]);
            }} />
          )}
          <section className="border-t border-border pt-5">
            <h3 className="font-bold">Quick Service audit</h3>
            {audit.isLoading ? <p className="py-4 text-sm text-muted-foreground">Loading audit…</p> : audit.isError ? <p className="py-4 text-sm text-muted-foreground">Audit history couldn’t be loaded.</p> : audit.data?.length ? <ol className="mt-3 divide-y divide-border">{audit.data.map((entry) => <li key={entry.id} className="flex flex-wrap justify-between gap-3 py-3"><div className="min-w-0"><p className="text-sm font-semibold">{entry.action.replaceAll("_", " ")}</p><p className="mt-1 text-sm text-muted-foreground">{entry.reason}</p></div><time className="text-xs text-muted-foreground">{new Date(entry.created_at).toLocaleString()}</time></li>)}</ol> : <p className="py-4 text-sm text-muted-foreground">No Quick Service changes recorded.</p>}
          </section>
        </div>
      ) : (
        <section className="space-y-4">
          <div><h3 className="font-bold">Reported chat conversations</h3><p className="mt-1 text-xs text-muted-foreground">Review submitted details and a limited message excerpt. Every status change is recorded.</p></div>
          {reports.isLoading ? <div className="h-40 animate-pulse bg-muted" /> : reports.isError ? <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border py-5"><p className="text-sm text-muted-foreground">Chat reports couldn’t be loaded.</p><Button variant="outline" onClick={() => { void reports.refetch(); }}>Try again</Button></div> : reports.data?.length ? <div className="divide-y divide-border">{reports.data.map((report) => <ChatReportRow key={report.report_id} report={report} onSaved={() => { void queryClient.invalidateQueries({ queryKey: ["admin-chat-reports"] }); }} />)}</div> : <p className="border-y border-border py-8 text-sm text-muted-foreground">No chat reports have been submitted.</p>}
        </section>
      )}
    </div>
  );
}

function QuickServiceForm({ settings, onSaved }: { settings: QuickConfig; onSaved: () => Promise<void> }) {
  const [config, setConfig] = useState(settings);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (reason.trim().length < 3) return toast.error("Add a reason for this change.");
    setBusy(true);
    const { error } = await supabase.rpc("manage_quick_service_settings", { _input: { ...config, reason: reason.trim() } });
    setBusy(false);
    if (error) return toast.error(error.message);
    setReason("");
    await onSaved();
    toast.success("Quick Service rules saved and audited.");
  };
  const toggleCategory = (id: string, checked: boolean) => setConfig((current) => ({ ...current, eligible_categories: checked ? [...current.eligible_categories, id] : current.eligible_categories.filter((item) => item !== id) }));
  return (
    <form onSubmit={(event) => { void save(event); }} className="space-y-5 border-t border-border pt-5">
      <div className="flex items-center justify-between gap-3"><div><h3 className="font-bold">Quick Service rules</h3><p className="mt-1 text-xs text-muted-foreground">Nearby matching uses opted-in locations. Distance is approximate, not an arrival-time estimate.</p></div><label className="flex items-center gap-2 text-sm font-semibold">Enabled<Switch checked={config.enabled} onCheckedChange={(checked) => setConfig((current) => ({ ...current, enabled: checked }))} /></label></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <NumberField label="Maximum matching distance (km)" value={config.max_distance_km} min={1} max={100} onChange={(value) => setConfig((current) => ({ ...current, max_distance_km: value }))} />
        <NumberField label="Location freshness (seconds)" value={config.location_freshness_seconds} min={30} max={600} onChange={(value) => setConfig((current) => ({ ...current, location_freshness_seconds: value }))} />
        <NumberField label="Online freshness (seconds)" value={config.presence_freshness_seconds} min={30} max={600} onChange={(value) => setConfig((current) => ({ ...current, presence_freshness_seconds: value }))} />
        <NumberField label="Maximum GPS accuracy (metres)" value={config.max_accuracy_m} min={25} max={5000} onChange={(value) => setConfig((current) => ({ ...current, max_accuracy_m: value }))} />
      </div>
      <fieldset className="space-y-3 border-b border-border pb-4"><legend className="text-sm font-semibold">Eligible service categories</legend><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{CATEGORIES.map((category) => <label key={category.id} className="flex items-center gap-2 border border-border px-3 py-2 text-xs"><Checkbox checked={config.eligible_categories.includes(category.id)} onCheckedChange={(checked) => toggleCategory(category.id, checked === true)} />{category.name}</label>)}</div></fieldset>
      <label className="block text-xs font-semibold">Reason for change<Input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} className="mt-1 h-10" placeholder="Why are these rules changing?" /></label>
      <div className="flex justify-end"><Button type="submit" disabled={busy}>{busy ? <Activity className="h-4 w-4 animate-pulse" /> : <Save className="h-4 w-4" />}Save Quick Service rules</Button></div>
    </form>
  );
}

function NumberField({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
  return <label className="block text-xs font-semibold">{label}<Input type="number" value={value} min={min} max={max} onChange={(event) => onChange(Number(event.target.value))} className="mt-1 h-10" /></label>;
}

function ChatReportRow({ report, onSaved }: { report: ChatReport; onSaved: () => void }) {
  const [status, setStatus] = useState(report.status);
  const [notes, setNotes] = useState(report.admin_notes ?? "");
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const context: unknown[] = Array.isArray(report.message_context) ? report.message_context : [];
  const save = async () => {
    setBusy(true);
    const { error } = await supabase.rpc("admin_manage_chat_report", { _report_id: report.report_id, _status: status, _notes: notes });
    setBusy(false);
    if (error) return toast.error(error.message);
    onSaved();
    toast.success("Chat report status saved.");
  };
  return (
    <article className="space-y-3 py-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h4 className="font-bold capitalize">{report.category.replaceAll("_", " ")}</h4><span className="border border-border px-2 py-0.5 text-[10px] uppercase">{report.status.replaceAll("_", " ")}</span></div><p className="mt-1 break-all font-mono text-[10px] text-muted-foreground">Report {report.report_id} · Conversation {report.conversation_id ?? "unavailable"}</p><p className="mt-2 whitespace-pre-wrap text-sm">{report.details}</p><p className="mt-1 break-all text-[10px] text-muted-foreground">Reporter · {report.reporter_id} · Reported account · {report.reported_user_id}</p></div><Button variant="outline" onClick={() => setExpanded((current) => !current)}>{expanded ? "Hide context" : "Review context"}</Button></div>
      {expanded && <div className="space-y-2 border-l-2 border-border pl-3">{context.length ? context.map((item, index) => {
        const entry: Record<string, unknown> = item && typeof item === "object" && !Array.isArray(item) ? item as Record<string, unknown> : {};
        return <p key={`${report.report_id}-${index}`} className="whitespace-pre-wrap text-xs"><span className="font-semibold">{String(entry["sender_id"] ?? "Account")}</span> · {String(entry["body"] ?? (entry["has_attachment"] === true ? "Photo attachment" : ""))}</p>;
      }) : <p className="text-xs text-muted-foreground">No message excerpt was included.</p>}</div>}
      <div className="grid gap-3 sm:grid-cols-[200px_minmax(0,1fr)_auto]"><label className="text-xs font-semibold">Status<select value={status} onChange={(event) => setStatus(event.target.value)} className="mt-1 h-10 w-full rounded-md border border-input bg-surface px-3 text-sm"><option value="open">Open</option><option value="under_review">Under review</option><option value="resolved">Resolved</option><option value="rejected">Rejected</option></select></label><label className="text-xs font-semibold">Owner note<Textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={2000} rows={2} className="mt-1" placeholder="Record the outcome or follow-up" /></label><div className="flex items-end"><Button onClick={() => void save()} disabled={busy}>{busy ? <Activity className="h-4 w-4 animate-pulse" /> : <AlertTriangle className="h-4 w-4" />}Save review</Button></div></div>
    </article>
  );
}