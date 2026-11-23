import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileText, Loader2, Search, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/auth";
import {
  createSupportEvidenceLinks,
  manageBookingSupportCase,
  saveBookingProtectionSettings,
  supportCaseReference,
  useAdminSupportCases,
  useBookingProtectionSettings,
  useSupportTimeline,
  type BookingProtectionSettings,
  type SupportCase,
  type SupportPriority,
  type SupportStatus,
} from "@/lib/booking-support";
import { CATEGORIES, DISPUTE_CATEGORIES, DISPUTE_STATUS_LABELS } from "@/lib/types";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

type SupportBooking = {
  id: string;
  date: string;
  time: string;
  address: string;
  category: string;
  price: number;
  payment_status: string;
  status: string;
  customer_id: string;
  professional_id: string;
};

type SupportProfessional = { id: string; user_id: string; name: string; category: string };
type AdminProfile = { id: string; name: string; email: string | null; phone: string | null };

const STATUS_OPTIONS: SupportStatus[] = ["open", "under_review", "awaiting_customer_response", "resolved", "closed", "rejected"];
const PRIORITY_OPTIONS: SupportPriority[] = ["low", "medium", "high", "urgent"];

function statusOptionLabel(status: SupportStatus) {
  return status === "rejected" ? "Closed (legacy)" : DISPUTE_STATUS_LABELS[status];
}

export function AdminSupport() {
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const { data: cases = [], isLoading: casesLoading, isError: casesError, refetch: refetchCases } = useAdminSupportCases(isAdmin);
  const { data: settings, isLoading: settingsLoading, isError: settingsError, refetch: refetchSettings } = useBookingProtectionSettings(isAdmin);

  const bookingIds = useMemo(
    () => [...new Set(cases.flatMap((supportCase) => supportCase.booking_id ? [supportCase.booking_id] : []))],
    [cases],
  );
  const { data: bookings = [], isLoading: bookingsLoading, isError: bookingsError } = useQuery({
    queryKey: ["admin-support-bookings", bookingIds],
    enabled: isAdmin && bookingIds.length > 0,
    queryFn: async () => {
      if (bookingIds.length === 0) return [];
      const { data, error } = await supabase
        .from("bookings")
        .select("id, date, time, address, category, price, payment_status, status, customer_id, professional_id")
        .in("id", bookingIds);
      if (error) throw error;
      return (data ?? []) as SupportBooking[];
    },
  });
  const professionalIds = useMemo(() => [...new Set(bookings.map((booking) => booking.professional_id))], [bookings]);
  const { data: professionals = [], isLoading: professionalsLoading, isError: professionalsError } = useQuery({
    queryKey: ["admin-support-professionals", professionalIds],
    enabled: isAdmin && professionalIds.length > 0,
    queryFn: async () => {
      if (professionalIds.length === 0) return [];
      const { data, error } = await supabase.from("professionals").select("id, user_id, name, category").in("id", professionalIds);
      if (error) throw error;
      return (data ?? []) as SupportProfessional[];
    },
  });
  const profileIds = useMemo(() => [...new Set([
    ...cases.flatMap((supportCase) => [supportCase.reporter_id, supportCase.reported_user_id].filter((id): id is string => Boolean(id))),
    ...bookings.map((booking) => booking.customer_id),
    ...professionals.map((professional) => professional.user_id),
  ])], [cases, bookings, professionals]);
  const { data: profiles = [], isLoading: profilesLoading, isError: profilesError } = useQuery({
    queryKey: ["admin-support-profiles", profileIds],
    enabled: isAdmin && profileIds.length > 0,
    queryFn: async () => {
      if (profileIds.length === 0) return [];
      const { data, error } = await supabase.from("profiles").select("id, name, email, phone").in("id", profileIds);
      if (error) throw error;
      return (data ?? []) as AdminProfile[];
    },
  });
  const filtered = useMemo(() => {
    const searchTerm = search.trim().toLowerCase().replace(/^psc-/, "").replaceAll("-", "");
    return cases.filter((supportCase) => {
      const statusMatches = statusFilter === "all"
        || (statusFilter === "closed" && ["closed", "rejected"].includes(supportCase.status))
        || supportCase.status === statusFilter;
      const categoryMatches = categoryFilter === "all" || supportCase.category === categoryFilter;
      const searchMatches = !searchTerm
        || supportCase.id.replaceAll("-", "").toLowerCase().includes(searchTerm)
        || (supportCase.booking_id ?? "").replaceAll("-", "").toLowerCase().includes(searchTerm);
      return statusMatches && categoryMatches && searchMatches;
    });
  }, [cases, categoryFilter, search, statusFilter]);

  return (
    <div className="space-y-6">
      <header className="border-b border-border pb-5">
        <h1 className="text-2xl font-extrabold">Booking Support & Protection</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">Review booking cases, record both sides of a discussion, and manage the support period. Protection means platform records and support access only—not insurance or guaranteed refunds.</p>
      </header>

      <Tabs defaultValue="cases" className="space-y-5">
        <TabsList>
          <TabsTrigger value="cases">Support cases</TabsTrigger>
          <TabsTrigger value="rules">Protection rules</TabsTrigger>
        </TabsList>
        <TabsContent value="cases" className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_200px_220px]">
            <label className="relative block">
              <Search className="absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
              <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search case or booking ID" className="pl-9" />
            </label>
            <label className="text-xs font-semibold">Status
              <select aria-label="Filter support cases by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="mt-1 h-10 w-full rounded-md border border-input bg-surface px-3 text-sm">
                <option value="all">All statuses</option>
                {STATUS_OPTIONS.map((status) => <option key={status} value={status}>{statusOptionLabel(status)}</option>)}
              </select>
            </label>
            <label className="text-xs font-semibold">Issue category
              <select aria-label="Filter support cases by category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="mt-1 h-10 w-full rounded-md border border-input bg-surface px-3 text-sm">
                <option value="all">All issue categories</option>
                {DISPUTE_CATEGORIES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
          </div>

          {casesLoading ? <div className="h-40 animate-pulse bg-muted" /> : casesError ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border py-6">
              <p className="text-sm text-muted-foreground">Support cases couldn’t be loaded.</p>
              <Button variant="outline" onClick={() => { void refetchCases(); }}>Try again</Button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="border-y border-border py-10 text-center">
              <ShieldCheck className="mx-auto h-7 w-7 text-muted-foreground" />
              <p className="mt-3 font-semibold">No cases match these filters</p>
            </div>
          ) : (
            <>
              {(bookingsError || profilesError || professionalsError) && <p role="status" className="border-y border-border py-3 text-sm text-muted-foreground">Some related details couldn’t be loaded; case actions remain available.</p>}
              <div className="divide-y divide-border">
                {filtered.map((supportCase) => (
                  <AdminSupportCaseRow
                    key={supportCase.id}
                    supportCase={supportCase}
                    booking={bookings.find((item) => item.id === supportCase.booking_id)}
                    professionals={professionals}
                    profiles={profiles}
                    resolutionOptions={settings?.resolution_options ?? []}
                    loadingRelated={bookingsLoading || profilesLoading || professionalsLoading}
                  />
                ))}
              </div>
            </>
          )}
        </TabsContent>
        <TabsContent value="rules">
          {settingsLoading ? <p className="border-y border-border py-6 text-sm text-muted-foreground">Loading protection rules…</p> : settingsError ? <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border py-6"><p className="text-sm text-muted-foreground">Protection rules couldn’t be loaded.</p><Button variant="outline" onClick={() => { void refetchSettings(); }}>Try again</Button></div> : settings ? <ProtectionSettingsForm settings={settings} /> : null}
        </TabsContent>
      </Tabs>
      <p className="text-[11px] text-muted-foreground">Every status change, private note, customer update, and settings change is recorded with an actor and timestamp.</p>
    </div>
  );
}

function AdminSupportCaseRow({
  supportCase,
  booking,
  professionals,
  profiles,
  resolutionOptions,
  loadingRelated,
}: {
  supportCase: SupportCase;
  booking: SupportBooking | undefined;
  professionals: SupportProfessional[];
  profiles: AdminProfile[];
  resolutionOptions: string[];
  loadingRelated: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [status, setStatus] = useState<SupportStatus>(supportCase.status);
  const [priority, setPriority] = useState<SupportPriority>(supportCase.priority);
  const [internalNote, setInternalNote] = useState("");
  const [customerUpdate, setCustomerUpdate] = useState("");
  const [resolution, setResolution] = useState(supportCase.resolution ?? "");
  const [resolutionOption, setResolutionOption] = useState("");
  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();
  const { data: timeline = [], isLoading: timelineLoading, isError: timelineError, refetch } = useSupportTimeline(supportCase.id, expanded);
  const caseCategory = DISPUTE_CATEGORIES.find((item) => item.id === supportCase.category)?.label ?? supportCase.category;
  const reporter = profiles.find((profile) => profile.id === supportCase.reporter_id);
  const reported = profiles.find((profile) => profile.id === supportCase.reported_user_id);
  const customer = profiles.find((profile) => profile.id === booking?.customer_id);
  const professional = professionals.find((item) => item.id === booking?.professional_id);
  const professionalProfile = profiles.find((profile) => profile.id === professional?.user_id);

  const save = async () => {
    setBusy(true);
    try {
      const finalResolution = [resolutionOption, resolution.trim()].filter(Boolean).join(" — ") || null;
      await manageBookingSupportCase({
        caseId: supportCase.id,
        status,
        priority,
        customerUpdate: customerUpdate.trim() || null,
        internalNote: internalNote.trim() || null,
        resolution: finalResolution,
      });
      setInternalNote("");
      setCustomerUpdate("");
      setResolution(finalResolution ?? "");
      setResolutionOption("");
      await queryClient.invalidateQueries({ queryKey: ["disputes"] });
      await queryClient.invalidateQueries({ queryKey: ["notifications"] });
      await queryClient.invalidateQueries({ queryKey: ["booking-protection-audit"] });
      toast.success("Support case updated and recorded.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The case couldn’t be updated.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="py-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-bold">{caseCategory}</h2>
            <span className="border border-border bg-secondary px-2 py-0.5 text-[11px] font-semibold">{DISPUTE_STATUS_LABELS[supportCase.status]}</span>
            <span className="text-[11px] font-semibold uppercase text-muted-foreground">{supportCase.priority}</span>
          </div>
          <p className="mt-1 break-all font-mono text-[11px] text-muted-foreground">{supportCaseReference(supportCase.id)} · {new Date(supportCase.created_at).toLocaleString()}</p>
          <p className="mt-2 text-sm">{supportCase.description}</p>
        </div>
        <Button variant="outline" onClick={() => setExpanded((value) => !value)}>{expanded ? "Hide details" : "Manage case"}</Button>
      </div>
      {expanded && (
        <div className="mt-5 space-y-5 border-t border-border pt-5">
          {loadingRelated ? <p className="text-xs text-muted-foreground">Loading related booking details…</p> : (
            <section className="grid gap-4 border-b border-border pb-4 sm:grid-cols-2">
              <div>
                <h3 className="text-xs font-bold uppercase text-muted-foreground">Reporting party</h3>
                <p className="mt-1 text-sm">{reporter?.name ?? supportCase.reporter_id}</p>
                {reporter?.email && <p className="break-all text-xs text-muted-foreground">{reporter.email}</p>}
                {reporter?.phone && <p className="text-xs text-muted-foreground">{reporter.phone}</p>}
              </div>
              <div>
                <h3 className="text-xs font-bold uppercase text-muted-foreground">Reported party</h3>
                <p className="mt-1 text-sm">{reported?.name ?? supportCase.reported_user_id ?? "Not recorded"}</p>
                {reported?.email && <p className="break-all text-xs text-muted-foreground">{reported.email}</p>}
                {reported?.phone && <p className="text-xs text-muted-foreground">{reported.phone}</p>}
              </div>
              {booking && (
                <div className="sm:col-span-2">
                  <h3 className="text-xs font-bold uppercase text-muted-foreground">Related booking</h3>
                  <p className="mt-1 break-all font-mono text-xs">{booking.id}</p>
                  <p className="mt-1 text-sm">{booking.category} · {booking.date} at {booking.time} · {booking.status}</p>
                  <p className="mt-1 break-words text-xs text-muted-foreground">{booking.address}</p>
                  <p className="mt-1 text-xs text-muted-foreground">₹{Number(booking.price).toLocaleString()} · payment {booking.payment_status}</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div><p className="text-[11px] font-semibold text-muted-foreground">Customer</p><p className="text-sm">{customer?.name ?? "Account profile unavailable"}</p>{customer?.email && <p className="break-all text-xs text-muted-foreground">{customer.email}</p>}</div>
                    <div><p className="text-[11px] font-semibold text-muted-foreground">Professional</p><p className="text-sm">{professional?.name ?? "Professional profile unavailable"}</p>{professionalProfile?.email && <p className="break-all text-xs text-muted-foreground">{professionalProfile.email}</p>}</div>
                  </div>
                </div>
              )}
            </section>
          )}

          {supportCase.evidence_urls.length > 0 && <AdminEvidencePreview paths={supportCase.evidence_urls} />}

          <section>
            <h3 className="text-sm font-bold">Case activity</h3>
            {timelineLoading ? <p className="mt-2 text-xs text-muted-foreground">Loading case activity…</p> : timelineError ? (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">Activity couldn’t be loaded.</p>
                <Button size="sm" variant="outline" onClick={() => { void refetch(); }}>Try again</Button>
              </div>
            ) : timeline.length === 0 ? <p className="mt-2 text-xs text-muted-foreground">No activity recorded.</p> : (
              <ol className="mt-3 space-y-3 border-l border-border pl-4">
                {timeline.map((event) => (
                  <li key={event.id}>
                    <p className="text-xs font-semibold">{event.action.replaceAll("_", " ")} · {event.customer_visible ? "Visible to parties" : "Internal"}</p>
                    {event.note && <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{event.note}</p>}
                    <p className="mt-1 break-all font-mono text-[10px] text-muted-foreground">{event.actor_id} · {new Date(event.created_at).toLocaleString()}</p>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
            <label className="text-xs font-semibold">Status
              <select value={status} onChange={(event) => {
                const next = STATUS_OPTIONS.find((option) => option === event.target.value);
                if (next) setStatus(next);
              }} className="mt-1 h-10 w-full rounded-md border border-input bg-surface px-3 text-sm">
                {STATUS_OPTIONS.map((option) => <option key={option} value={option}>{statusOptionLabel(option)}</option>)}
              </select>
            </label>
            <label className="text-xs font-semibold">Priority
              <select value={priority} onChange={(event) => {
                const next = PRIORITY_OPTIONS.find((option) => option === event.target.value);
                if (next) setPriority(next);
              }} className="mt-1 h-10 w-full rounded-md border border-input bg-surface px-3 text-sm">
                {PRIORITY_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </label>
            <label className="text-xs font-semibold">Customer-visible update
              <Textarea value={customerUpdate} onChange={(event) => setCustomerUpdate(event.target.value)} maxLength={2000} rows={3} className="mt-1" placeholder="Share an update with both booking parties." />
            </label>
            <label className="text-xs font-semibold">Internal note
              <Textarea value={internalNote} onChange={(event) => setInternalNote(event.target.value)} maxLength={2000} rows={3} className="mt-1" placeholder="Visible only to the platform owner." />
            </label>
            <div className="space-y-2 sm:col-span-2">
              <Label className="text-xs font-semibold">Resolution details</Label>
              {resolutionOptions.length > 0 && (
                <select aria-label="Resolution label" value={resolutionOption} onChange={(event) => setResolutionOption(event.target.value)} className="h-10 w-full rounded-md border border-input bg-surface px-3 text-sm">
                  <option value="">Choose a resolution label (optional)</option>
                  {resolutionOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              )}
              <Textarea value={resolution} onChange={(event) => setResolution(event.target.value)} maxLength={2000} rows={3} placeholder="Record the customer-visible outcome. This does not issue a refund." />
            </div>
            <div className="flex justify-end sm:col-span-2">
              <Button onClick={save} disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                Save case update
              </Button>
            </div>
          </section>
        </div>
      )}
    </article>
  );
}

function AdminEvidencePreview({ paths }: { paths: string[] }) {
  const { data: links = [], isLoading, isError } = useQuery({
    queryKey: ["admin-support-evidence", paths],
    queryFn: () => createSupportEvidenceLinks(paths),
  });
  if (isLoading) return <p className="text-xs text-muted-foreground">Loading private evidence…</p>;
  if (isError) return <p className="text-xs text-muted-foreground">Private evidence couldn’t be opened.</p>;
  return (
    <section>
      <h3 className="text-sm font-bold">Private evidence</h3>
      <div className="mt-2 flex flex-wrap gap-3">
        {links.map((link, index) => <a key={link.path} href={link.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 border border-border px-3 py-2 text-xs font-semibold"><FileText className="h-4 w-4" /> Open photo {index + 1}</a>)}
      </div>
    </section>
  );
}

function ProtectionSettingsForm({ settings }: { settings: BookingProtectionSettings }) {
  const queryClient = useQueryClient();
  const [enabled, setEnabled] = useState(settings.enabled);
  const [categories, setCategories] = useState(settings.eligible_categories);
  const [days, setDays] = useState(settings.support_window_days);
  const [issueCategories, setIssueCategories] = useState(settings.issue_categories);
  const [resolutionText, setResolutionText] = useState(settings.resolution_options.join("\n"));
  const [busy, setBusy] = useState(false);
  const { data: audit = [], isLoading: auditLoading, isError: auditError, refetch: refetchAudit } = useQuery({
    queryKey: ["booking-protection-audit"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("booking_protection_audit")
        .select("id, actor_id, action, previous_settings, new_settings, created_at")
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    setEnabled(settings.enabled);
    setCategories(settings.eligible_categories);
    setDays(settings.support_window_days);
    setIssueCategories(settings.issue_categories);
    setResolutionText(settings.resolution_options.join("\n"));
  }, [settings]);

  const save = async () => {
    const resolutionOptions = resolutionText.split("\n").map((line) => line.trim()).filter(Boolean);
    if (!Number.isInteger(days) || days < 1 || days > 365) return toast.error("Choose a support period from 1 to 365 days.");
    if (resolutionOptions.length < 1 || resolutionOptions.length > 8) return toast.error("Add between one and eight resolution labels.");
    setBusy(true);
    try {
      await saveBookingProtectionSettings({
        enabled,
        eligible_categories: categories,
        support_window_days: days,
        issue_categories: issueCategories,
        resolution_options: resolutionOptions,
      });
      await queryClient.invalidateQueries({ queryKey: ["booking-protection-settings"] });
      await queryClient.invalidateQueries({ queryKey: ["booking-protection-audit"] });
      toast.success("Protection rules saved and recorded.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Protection rules couldn’t be saved.");
    } finally {
      setBusy(false);
    }
  };

  const toggleCategory = (value: string, checked: boolean) => {
    setCategories((current) => checked ? [...new Set([...current, value])] : current.filter((item) => item !== value));
  };
  const toggleIssue = (value: (typeof DISPUTE_CATEGORIES)[number]["id"], checked: boolean) => {
    setIssueCategories((current) => checked ? [...new Set([...current, value])] : current.filter((item) => item !== value));
  };

  return (
    <div className="space-y-8">
      <section className="space-y-6 border-y border-border py-5">
        <div className="flex items-center justify-between gap-4">
          <div><h2 className="font-bold">Protection labels</h2><p className="text-xs text-muted-foreground">Turn eligibility labels on or off for supported platform bookings.</p></div>
          <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="Enable booking protection labels" />
        </div>
        <div>
          <h3 className="text-sm font-bold">Eligible service categories</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {CATEGORIES.map((item) => (
              <label key={item.id} className="flex items-center gap-2 text-sm">
                <Checkbox checked={categories.includes(item.id)} onCheckedChange={(checked) => toggleCategory(item.id, checked === true)} />
                {item.name}
              </label>
            ))}
          </div>
        </div>
        <label className="block max-w-xs text-xs font-semibold">Support window after completion (days)
          <Input type="number" min={1} max={365} value={days} onChange={(event) => setDays(Number(event.target.value))} className="mt-1" />
        </label>
        <div>
          <h3 className="text-sm font-bold">Issue categories</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {DISPUTE_CATEGORIES.map((item) => (
              <label key={item.id} className="flex items-center gap-2 text-sm">
                <Checkbox checked={issueCategories.includes(item.id)} onCheckedChange={(checked) => toggleIssue(item.id, checked === true)} />
                {item.label}
              </label>
            ))}
          </div>
        </div>
        <label className="block max-w-2xl text-xs font-semibold">Resolution labels (one per line; labels do not trigger refunds)
          <Textarea value={resolutionText} onChange={(event) => setResolutionText(event.target.value)} rows={4} maxLength={800} className="mt-1" />
        </label>
        <Button onClick={save} disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
          Save protection rules
        </Button>
      </section>

      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="font-bold">Settings history</h2><p className="text-xs text-muted-foreground">Owner changes are retained with the account that made them.</p></div>
          {auditError && <Button size="sm" variant="outline" onClick={() => { void refetchAudit(); }}>Try again</Button>}
        </div>
        {auditLoading ? <p className="mt-3 text-sm text-muted-foreground">Loading settings history…</p> : auditError ? <p className="mt-3 text-sm text-muted-foreground">Settings history couldn’t be loaded.</p> : audit.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No settings changes recorded yet.</p> : (
          <ol className="mt-3 divide-y divide-border">
            {audit.map((entry) => <li key={entry.id} className="flex flex-wrap justify-between gap-2 py-3 text-xs"><span className="min-w-0"><strong>{entry.action.replaceAll("_", " ")}</strong><br /><span className="break-all font-mono text-muted-foreground">Owner account · {entry.actor_id}</span></span><span className="text-muted-foreground">{new Date(entry.created_at).toLocaleString()}</span></li>)}
          </ol>
        )}
      </section>
    </div>
  );
}