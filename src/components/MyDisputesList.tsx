import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock3, FileText, Loader2, MessageSquare, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/auth";
import {
  createSupportEvidenceLinks,
  replyToBookingSupportCase,
  supportCaseReference,
  useMySupportCases,
  useSupportTimeline,
  type SupportCase,
} from "@/lib/booking-support";
import { DISPUTE_CATEGORIES, DISPUTE_STATUS_LABELS } from "@/lib/types";
import { toast } from "sonner";

const STATUS_TONE = {
  open: "border-warning/30 bg-warning/10 text-warning-foreground",
  under_review: "border-primary/30 bg-primary/10 text-primary",
  awaiting_customer_response: "border-warning/30 bg-warning/10 text-warning-foreground",
  resolved: "border-success/30 bg-success/10 text-success",
  closed: "border-border bg-muted text-muted-foreground",
  rejected: "border-border bg-muted text-muted-foreground",
} as const;

export function MyDisputesList({ userId }: { userId: string }) {
  const { data: cases = [], isLoading, isError, refetch } = useMySupportCases(userId);

  if (isLoading) return <div className="space-y-3"><div className="h-24 animate-pulse bg-muted" /><div className="h-24 animate-pulse bg-muted" /></div>;
  if (isError) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border py-6">
        <p className="text-sm text-muted-foreground">Support cases couldn’t be loaded.</p>
        <Button variant="outline" onClick={() => { void refetch(); }}>Try again</Button>
      </div>
    );
  }
  if (cases.length === 0) {
    return (
      <div className="border-y border-border py-10 text-center">
        <ShieldCheck className="mx-auto h-7 w-7 text-muted-foreground" />
        <p className="mt-3 font-semibold">No support cases yet</p>
        <p className="mt-1 text-sm text-muted-foreground">Cases opened by you or about one of your bookings will appear here.</p>
      </div>
    );
  }

  return <div className="divide-y divide-border">{cases.map((supportCase) => <SupportCaseRow key={supportCase.id} supportCase={supportCase} userId={userId} />)}</div>;
}

function SupportCaseRow({ supportCase, userId }: { supportCase: SupportCase; userId: string }) {
  const [expanded, setExpanded] = useState(false);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const queryClient = useQueryClient();
  const { data: timeline = [], isLoading, isError, refetch } = useSupportTimeline(supportCase.id, expanded);
  const category = DISPUTE_CATEGORIES.find((item) => item.id === supportCase.category)?.label ?? supportCase.category;
  const isReporter = supportCase.reporter_id === userId;
  const closed = ["resolved", "closed", "rejected"].includes(supportCase.status);

  const submitReply = async () => {
    const trimmed = message.trim();
    if (!trimmed) return;
    setSending(true);
    try {
      await replyToBookingSupportCase(supportCase.id, trimmed);
      setMessage("");
      await queryClient.invalidateQueries({ queryKey: ["disputes"] });
      toast.success("Your response was added.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Your response couldn’t be sent.");
    } finally {
      setSending(false);
    }
  };

  return (
    <article className="py-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-bold">{category}</h2>
            <span className={`border px-2 py-0.5 text-[11px] font-semibold ${STATUS_TONE[supportCase.status]}`}>
              {DISPUTE_STATUS_LABELS[supportCase.status]}
            </span>
          </div>
          <p className="mt-1 break-all font-mono text-[11px] text-muted-foreground">{supportCaseReference(supportCase.id)}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {isReporter ? "Submitted by you" : "A booking partner opened this case"} · {new Date(supportCase.created_at).toLocaleString()}
          </p>
          {supportCase.booking_id && <p className="mt-1 break-all text-[11px] text-muted-foreground">Booking {supportCase.booking_id}</p>}
        </div>
        <Button type="button" variant="outline" onClick={() => setExpanded((value) => !value)}>
          <MessageSquare className="h-4 w-4" /> {expanded ? "Hide updates" : "View updates"}
        </Button>
      </div>

      <p className="mt-3 whitespace-pre-wrap text-sm">{supportCase.description}</p>
      {supportCase.evidence_urls.length > 0 && (
        <SupportEvidence paths={supportCase.evidence_urls} canView={isReporter} />
      )}
      {supportCase.resolution && (
        <div className="mt-3 border-y border-success/30 py-3">
          <p className="text-[11px] font-bold text-success">Resolution</p>
          <p className="mt-1 whitespace-pre-wrap text-sm">{supportCase.resolution}</p>
        </div>
      )}

      {expanded && (
        <div className="mt-4 space-y-4 border-t border-border pt-4">
          <div>
            <h3 className="text-sm font-bold">Case updates</h3>
            {isLoading ? <p className="mt-2 text-xs text-muted-foreground">Loading updates…</p> : isError ? (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">Updates couldn’t be loaded.</p>
                <Button variant="outline" size="sm" onClick={() => { void refetch(); }}>Try again</Button>
              </div>
            ) : timeline.length === 0 ? <p className="mt-2 text-xs text-muted-foreground">No updates are recorded yet.</p> : (
              <ol className="mt-3 space-y-3 border-l border-border pl-4">
                {timeline.map((event) => (
                  <li key={event.id}>
                    <p className="text-xs font-semibold">{event.action.replaceAll("_", " ")}</p>
                    {event.note && <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{event.note}</p>}
                    <p className="mt-1 text-[11px] text-muted-foreground">{new Date(event.created_at).toLocaleString()}</p>
                  </li>
                ))}
              </ol>
            )}
          </div>
          {!closed && (
            <div className="space-y-2">
              <label htmlFor={`case-reply-${supportCase.id}`} className="text-xs font-semibold">Add a response</label>
              <Textarea id={`case-reply-${supportCase.id}`} value={message} onChange={(event) => setMessage(event.target.value)} rows={3} maxLength={2000} placeholder="Share information with the other booking party and support team." />
              <div className="flex justify-end">
                <Button onClick={submitReply} disabled={sending || !message.trim()}>
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageSquare className="h-4 w-4" />}
                  Send response
                </Button>
              </div>
            </div>
          )}
          {supportCase.status === "awaiting_customer_response" && !isReporter && (
            <p className="flex items-center gap-2 text-xs text-warning-foreground"><Clock3 className="h-4 w-4" /> Support is waiting for the customer’s response.</p>
          )}
        </div>
      )}
    </article>
  );
}

function SupportEvidence({ paths, canView }: { paths: string[]; canView: boolean }) {
  const { data: links = [], isLoading, isError } = useQuery({
    queryKey: ["support-evidence-links", paths],
    enabled: canView,
    queryFn: () => createSupportEvidenceLinks(paths),
  });

  if (!canView) return <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground"><FileText className="h-3.5 w-3.5" /> {paths.length} private photo{paths.length === 1 ? "" : "s"} available to the submitter and support team.</p>;
  if (isLoading) return <p className="mt-2 text-xs text-muted-foreground">Loading your private photos…</p>;
  if (isError) return <p className="mt-2 text-xs text-muted-foreground">Your photos couldn’t be opened.</p>;
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {links.map((link, index) => <a key={link.path} href={link.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 border border-border px-3 py-2 text-xs font-semibold"><FileText className="h-3.5 w-3.5" /> Photo {index + 1}</a>)}
    </div>
  );
}