import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Award, BarChart3, CalendarDays, CircleHelp, Coins, MapPin, RefreshCw, Repeat2, Save, ShieldCheck, TrendingUp, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CATEGORIES } from "@/lib/types";
import { useAuth } from "@/lib/auth";
import {
  manageBusinessGrowth,
  useBusinessGrowthAnalytics,
  useBusinessGrowthSettings,
  type BusinessGrowthAnalytics,
  type GrowthCampaign,
  type GrowthTier,
} from "@/lib/growth";
import { toast } from "sonner";
import { AdminOperationsPanel } from "@/components/AdminOperationsPanel";

export const Route = createFileRoute("/_authenticated/admin/growth")({
  component: BusinessGrowthPage,
  head: () => ({ meta: [
    { title: "Business Growth & Retention | ProService Admin" },
    { name: "description", content: "Review real repeat-booking, professional growth, and commission data in the ProService owner portal." },
    { property: "og:title", content: "Business Growth & Retention | ProService Admin" },
    { property: "og:description", content: "Review real repeat-booking, professional growth, and commission data in the ProService owner portal." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
});

type Range = "7" | "30" | "90" | "custom";
type View = "overview" | "program" | "campaigns" | "audit" | "operations";

function dayString(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dateRange(days: number) {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - days + 1);
  return { from: dayString(start), to: dayString(end) };
}

function money(value: number) {
  return `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function BusinessGrowthPage() {
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [range, setRange] = useState<Range>("30");
  const [customFrom, setCustomFrom] = useState(() => dateRange(30).from);
  const [customTo, setCustomTo] = useState(() => dayString(new Date()));
  const [view, setView] = useState<View>("overview");
  const [busy, setBusy] = useState(false);
  const dates = range === "custom" ? { from: customFrom, to: customTo } : dateRange(Number(range));
  const customRangeDays = (Date.parse(dates.to) - Date.parse(dates.from)) / 86400000;
  const validDateRange = range !== "custom" || (Boolean(dates.from) && Boolean(dates.to) && customRangeDays >= 0 && customRangeDays <= 365);
  const analytics = useBusinessGrowthAnalytics(dates.from, dates.to, isAdmin && validDateRange);
  const settings = useBusinessGrowthSettings(isAdmin);

  const save = async (action: "settings" | "campaign", input: Record<string, unknown>) => {
    setBusy(true);
    try {
      const result = await manageBusinessGrowth(action, input);
      queryClient.setQueryData(["business-growth-settings"], result);
      await queryClient.invalidateQueries({ queryKey: ["business-growth-settings"] });
      await queryClient.invalidateQueries({ queryKey: ["business-growth-analytics"] });
      toast.success(action === "settings" ? "Growth and commission rules saved." : "Growth campaign saved.");
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Business growth settings couldn’t be saved.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (!isAdmin) return null;

  return (
    <div className="min-w-0 space-y-6">
      <header className="border-b border-border pb-5">
        <h1 className="text-2xl font-extrabold">Business Growth & Retention</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">Actual completed bookings, repeat activity, recorded fees, and configurable professional growth rules.</p>
      </header>

      <div role="tablist" aria-label="Business growth views" className="flex flex-wrap gap-1 border-b border-border pb-3">
        {([
          ["overview", "Overview", BarChart3],
          ["program", "Growth & commission rules", Award],
          ["campaigns", "Professional campaigns", TrendingUp],
          ["audit", "Audit history", ShieldCheck],
          ["operations", "Service operations", MapPin],
        ] as const).map(([id, label, Icon]) => <Button key={id} role="tab" aria-selected={view === id} variant={view === id ? "secondary" : "ghost"} onClick={() => setView(id)}><Icon className="h-4 w-4" />{label}</Button>)}
      </div>

      {view === "overview" && (
        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-bold">Marketplace performance</h2>
              <p className="mt-1 text-xs text-muted-foreground">Reporting period uses the recorded service date.</p>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <div className="flex flex-wrap gap-1" aria-label="Analytics period">
                {(["7", "30", "90", "custom"] as const).map((value) => <Button key={value} size="sm" variant={range === value ? "secondary" : "outline"} onClick={() => setRange(value)}>{value === "custom" ? "Custom" : `${value} days`}</Button>)}
              </div>
              {range === "custom" && <div className="grid grid-cols-2 gap-2"><label className="text-[11px] font-semibold">From<Input aria-label="Analytics start date" type="date" value={customFrom} max={customTo} onChange={(event) => setCustomFrom(event.target.value)} className="mt-1 h-9" /></label><label className="text-[11px] font-semibold">To<Input aria-label="Analytics end date" type="date" value={customTo} min={customFrom} max={dayString(new Date())} onChange={(event) => setCustomTo(event.target.value)} className="mt-1 h-9" /></label></div>}
            </div>
          </div>
          {!validDateRange ? <p role="status" className="border-y border-warning/30 py-4 text-sm text-warning-foreground">Choose a valid range of up to 366 days.</p> : analytics.isLoading ? <div className="h-48 animate-pulse bg-muted" /> : analytics.isError || !analytics.data ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border py-6"><p className="text-sm text-muted-foreground">Business analytics couldn’t be loaded.</p><Button variant="outline" onClick={() => { void analytics.refetch(); }}><RefreshCw className="h-4 w-4" /> Try again</Button></div>
          ) : <BusinessOverview data={analytics.data} />}
        </section>
      )}

      {view === "program" && (settings.isLoading ? <div className="h-48 animate-pulse bg-muted" /> : settings.isError || !settings.data ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border py-6"><p className="text-sm text-muted-foreground">Growth rules couldn’t be loaded.</p><Button variant="outline" onClick={() => { void settings.refetch(); }}>Try again</Button></div>
      ) : <GrowthSettingsForm key={JSON.stringify(settings.data.settings)} settings={settings.data.settings} busy={busy} onSave={save} />)}

      {view === "campaigns" && (settings.isLoading ? <div className="h-48 animate-pulse bg-muted" /> : settings.isError || !settings.data ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border py-6"><p className="text-sm text-muted-foreground">Growth campaigns couldn’t be loaded.</p><Button variant="outline" onClick={() => { void settings.refetch(); }}>Try again</Button></div>
      ) : <GrowthCampaigns campaigns={settings.data.campaigns} busy={busy} onSave={save} />)}

      {view === "audit" && (settings.isLoading ? <div className="h-48 animate-pulse bg-muted" /> : settings.isError || !settings.data ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border py-6"><p className="text-sm text-muted-foreground">Audit history couldn’t be loaded.</p><Button variant="outline" onClick={() => { void settings.refetch(); }}>Try again</Button></div>
      ) : <section><h2 className="font-bold">Business growth changes</h2><p className="mt-1 text-xs text-muted-foreground">Every tier, commission, and campaign change records its reason and the owner account.</p>{settings.data.audit.length === 0 ? <p className="mt-4 border-y border-border py-6 text-sm text-muted-foreground">No growth-control changes recorded.</p> : <ol className="mt-3 divide-y divide-border">{settings.data.audit.map((entry) => <li key={entry.id} className="flex flex-wrap justify-between gap-3 py-4"><div className="min-w-0"><p className="text-sm font-semibold">{entry.action.replaceAll("_", " ")}</p><p className="mt-1 text-sm text-muted-foreground">{entry.reason}</p><p className="mt-1 break-all font-mono text-[10px] text-muted-foreground">Owner account · {entry.actor_id}</p></div><time className="text-xs text-muted-foreground">{new Date(entry.created_at).toLocaleString()}</time></li>)}</ol>}</section>)}

      {view === "operations" && <AdminOperationsPanel />}
    </div>
  );
}

function BusinessOverview({ data }: { data: BusinessGrowthAnalytics }) {
  const figures = [
    { label: "Registered customers", value: data.registered_customers.toLocaleString(), Icon: UsersRound },
    { label: "Registered professionals", value: data.registered_professionals.toLocaleString(), Icon: Award },
    { label: "Verified professionals", value: data.verified_professionals.toLocaleString(), Icon: ShieldCheck },
    { label: "Active professionals", value: data.active_professionals.toLocaleString(), Icon: TrendingUp },
    { label: "Completed bookings", value: data.completed_bookings.toLocaleString(), Icon: CalendarDays },
    { label: "Pending bookings", value: data.pending_bookings.toLocaleString(), Icon: CircleHelp },
    { label: "Cancelled bookings", value: data.cancelled_bookings.toLocaleString(), Icon: CircleHelp },
    { label: "First-time customers", value: data.first_time_customers.toLocaleString(), Icon: UsersRound },
    { label: "Repeat booking rate", value: `${data.repeat_booking_rate.toFixed(1)}%`, Icon: TrendingUp },
    { label: "Returning customers", value: data.returning_customers.toLocaleString(), Icon: Repeat2 },
    { label: "Repeat customers in period", value: data.repeat_customers_in_period.toLocaleString(), Icon: Repeat2 },
    { label: "Repeat booking value", value: money(data.repeat_booking_value), Icon: Coins },
    { label: "Recorded platform commission", value: money(data.platform_commission), Icon: Coins },
    { label: "Reward points issued / redeemed", value: `${data.loyalty_points_issued.toLocaleString()} / ${data.loyalty_points_redeemed.toLocaleString()}`, Icon: Award },
  ];
  const maxCompleted = Math.max(1, ...data.monthly.map((item) => item.completed_bookings));

  return (
    <>
      <div className="border-y border-border py-3 text-xs text-muted-foreground">{data.period_from} – {data.period_to} · Repeat rate follows the brief’s definition: customers with more than one completed booking during the selected period.</div>
      <div className="grid gap-x-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {figures.map(({ label, value, Icon }) => <div key={label} className="min-w-0 border-b border-border py-4"><div className="flex items-center gap-2 text-primary"><Icon className="h-4 w-4" /><span className="text-xs font-semibold">{label}</span></div><p className="mt-2 break-words text-xl font-extrabold">{value}</p></div>)}
      </div>
      {data.commission_data_incomplete_count > 0 && <p role="status" className="border-y border-warning/30 py-3 text-sm text-warning-foreground">Commission data is incomplete for {data.commission_data_incomplete_count} completed bookings with no recorded fee. Reported commission totals include stored fees only.</p>}
      <p className="text-xs text-muted-foreground">Repeat booking value is the stored price for completed repeat services, not a claim that each booking was paid. Commission totals use recorded platform fees.</p>

      <section className="border-t border-border pt-5">
        <h2 className="font-bold">Monthly activity</h2>
        {data.monthly.length === 0 ? <p className="mt-3 border-y border-border py-5 text-sm text-muted-foreground">No completed bookings in this period.</p> : <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">{data.monthly.map((month) => <div key={month.month} className="min-w-0 border-b border-border pb-3"><div className="flex h-24 items-end border-b border-border"><div role="img" aria-label={`${month.completed_bookings} completed bookings in ${month.month}`} className="w-full bg-primary" style={{ height: `${Math.max(8, month.completed_bookings / maxCompleted * 100)}%` }} /></div><p className="mt-2 text-xs font-semibold">{month.month}</p><p className="text-[11px] text-muted-foreground">{month.completed_bookings} completed · {month.repeat_bookings} repeat</p></div>)}</div>}
      </section>

      <div className="grid gap-7 border-t border-border pt-5 lg:grid-cols-2">
        <section><h2 className="font-bold">Repeat services by category</h2>{data.category_breakdown.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No category data for this period.</p> : <div className="mt-3 divide-y divide-border">{data.category_breakdown.map((item) => <div key={item.category} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><span className="capitalize">{item.category.replaceAll("-", " ")}</span><span className="text-muted-foreground">{item.repeat_bookings} repeat · {money(item.repeat_service_value)}</span></div>)}</div>}</section>
        <section><h2 className="font-bold">Professionals with repeat bookings</h2>{data.top_repeat_professionals.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No repeat professional bookings in this period.</p> : <div className="mt-3 divide-y divide-border">{data.top_repeat_professionals.map((item) => <div key={item.professional_id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><span>{item.name}</span><span className="text-muted-foreground">{item.repeat_bookings} repeat bookings</span></div>)}</div>}</section>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-sm"><span>{data.active_customer_reward_campaigns} active customer rewards campaigns · {data.active_professional_growth_campaigns} professional growth campaigns</span><Button asChild variant="outline"><Link to="/admin/rewards">Manage customer rewards <ArrowUpRight className="h-4 w-4" /></Link></Button></div>
    </>
  );
}

function GrowthSettingsForm({ settings, busy, onSave }: { settings: { tiers: GrowthTier[]; default_commission_rate: number; category_commission_rates: Record<string, number> }; busy: boolean; onSave: (action: "settings" | "campaign", input: Record<string, unknown>) => Promise<boolean> }) {
  const [tiers, setTiers] = useState(settings.tiers);
  const [defaultRate, setDefaultRate] = useState(settings.default_commission_rate);
  const [categoryRates, setCategoryRates] = useState(settings.category_commission_rates);
  const [reason, setReason] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (reason.trim().length < 3) return toast.error("Add a reason for this change.");
    if (tiers.some((tier) => !tier.name.trim() || tier.benefits.length === 0)) return toast.error("Each level needs a name and at least one benefit.");
    if (defaultRate < 0 || defaultRate > 100 || Object.values(categoryRates).some((rate) => rate < 0 || rate > 100)) return toast.error("Commission rates must be between 0% and 100%.");
    if (await onSave("settings", { tiers, default_commission_rate: defaultRate, category_commission_rates: categoryRates, reason })) setReason("");
  };

  return (
    <form onSubmit={(event) => { void submit(event); }} className="space-y-8">
      <div><h2 className="font-bold">Professional growth levels</h2><p className="mt-1 text-xs text-muted-foreground">Rules are visible and based on verified status, completed services, repeat jobs, and actual reviews. Levels do not change search relevance or availability.</p></div>
      <div className="space-y-4">{tiers.map((tier, index) => <section key={tier.id} className="space-y-3 border-b border-border pb-5">
        <div className="flex items-center gap-2 text-primary"><Award className="h-4 w-4" /><h3 className="font-semibold">{tier.id.charAt(0).toUpperCase() + tier.id.slice(1)}</h3></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Level name"><Input value={tier.name} maxLength={60} onChange={(event) => setTiers((current) => current.map((item, i) => i === index ? { ...item, name: event.target.value } : item))} /></Field>
          <NumberField label="Completed bookings" value={tier.min_completed} min={0} onChange={(value) => setTiers((current) => current.map((item, i) => i === index ? { ...item, min_completed: value } : item))} />
          <NumberField label="Repeat bookings" value={tier.min_repeat_bookings} min={0} onChange={(value) => setTiers((current) => current.map((item, i) => i === index ? { ...item, min_repeat_bookings: value } : item))} />
          <NumberField label="Minimum reviews" value={tier.min_reviews} min={0} onChange={(value) => setTiers((current) => current.map((item, i) => i === index ? { ...item, min_reviews: value } : item))} />
          <NumberField label="Minimum rating" value={tier.min_rating} min={0} max={5} step={0.1} onChange={(value) => setTiers((current) => current.map((item, i) => i === index ? { ...item, min_rating: value } : item))} />
        </div>
        <Field label="Benefits (one per line)"><Textarea value={tier.benefits.join("\n")} rows={3} maxLength={800} onChange={(event) => setTiers((current) => current.map((item, i) => i === index ? { ...item, benefits: event.target.value.split("\n").map((value) => value.trim()).filter(Boolean) } : item))} /></Field>
      </section>)}</div>

      <section className="space-y-4 border-t border-border pt-5">
        <div><h2 className="font-bold">Commission settings for new bookings</h2><p className="mt-1 text-xs text-muted-foreground">Past booking fees remain unchanged. The default stays at the current 5% unless the owner changes it.</p></div>
        <div className="max-w-xs"><NumberField label="Default commission (%)" value={defaultRate} min={0} max={100} step={0.1} onChange={setDefaultRate} /></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{CATEGORIES.map((category) => <Field key={category.id} label={`${category.name} override (%)`}><Input type="number" min={0} max={100} step={0.1} placeholder={`Default · ${defaultRate}%`} value={categoryRates[category.id] ?? ""} onChange={(event) => setCategoryRates((current) => {
          const next = { ...current };
          if (event.target.value === "") delete next[category.id];
          else next[category.id] = Number(event.target.value);
          return next;
        })} /></Field>)}</div>
      </section>

      <Field label="Reason for change"><Input value={reason} onChange={(event) => setReason(event.target.value)} minLength={3} maxLength={500} required /></Field>
      <Button type="submit" disabled={busy}><Save className="h-4 w-4" /> Save growth and commission rules</Button>
    </form>
  );
}

type CampaignDraft = Omit<GrowthCampaign, "id" | "created_by" | "created_at" | "updated_at" | "starts_at" | "ends_at"> & { id: string; starts_at: string; ends_at: string };

function localDateTime(value: Date) {
  const local = new Date(value.getTime() - value.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function emptyCampaign(): CampaignDraft {
  const start = new Date();
  const end = new Date(start);
  end.setDate(end.getDate() + 30);
  return { id: "", name: "", description: "", benefit_type: "recognition", benefit: "", eligible_categories: [], minimum_completed_bookings: 0, minimum_repeat_bookings: 0, minimum_rating: 0, minimum_reviews: 0, starts_at: localDateTime(start), ends_at: localDateTime(end), active: true };
}

function GrowthCampaigns({ campaigns, busy, onSave }: { campaigns: GrowthCampaign[]; busy: boolean; onSave: (action: "settings" | "campaign", input: Record<string, unknown>) => Promise<boolean> }) {
  const [draft, setDraft] = useState<CampaignDraft>(emptyCampaign);
  const [reason, setReason] = useState("");
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (reason.trim().length < 3) return toast.error("Add a reason for this campaign change.");
    if (new Date(draft.ends_at) <= new Date(draft.starts_at)) return toast.error("The campaign end must be after its start.");
    const input = { ...draft, starts_at: new Date(draft.starts_at).toISOString(), ends_at: new Date(draft.ends_at).toISOString(), reason };
    if (await onSave("campaign", input)) { setDraft(emptyCampaign()); setReason(""); }
  };

  return (
    <div className="space-y-8">
      <section>
        <div><h2 className="font-bold">Professional growth campaigns</h2><p className="mt-1 text-xs text-muted-foreground">Campaigns provide recognition or promotional eligibility only. Customer points stay in the existing Loyalty & Rewards system.</p></div>
        {campaigns.length === 0 ? <p className="mt-4 border-y border-border py-5 text-sm text-muted-foreground">No professional growth campaigns configured.</p> : <div className="mt-4 divide-y divide-border">{campaigns.map((campaign) => <article key={campaign.id} className="flex flex-wrap items-start justify-between gap-4 py-4"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{campaign.name}</h3><span className="border border-border px-2 py-0.5 text-[10px] font-semibold">{campaign.active ? "Enabled" : "Paused"}</span></div>{campaign.description && <p className="mt-1 text-sm text-muted-foreground">{campaign.description}</p>}<p className="mt-1 text-xs text-primary">{campaign.benefit} · {campaign.benefit_type.replaceAll("_", " ")}</p><p className="mt-1 text-[11px] text-muted-foreground">{campaign.minimum_completed_bookings} completed · {campaign.minimum_repeat_bookings} repeat · rating {campaign.minimum_rating.toFixed(1)}+ · {new Date(campaign.starts_at).toLocaleDateString()}–{new Date(campaign.ends_at).toLocaleDateString()}</p></div><Button type="button" variant="outline" onClick={() => setDraft({ ...campaign, starts_at: localDateTime(new Date(campaign.starts_at)), ends_at: localDateTime(new Date(campaign.ends_at)) })}>Edit campaign</Button></article>)}</div>}
      </section>

      <form onSubmit={(event) => { void submit(event); }} className="space-y-4 border-t border-border pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-bold">{draft.id ? "Edit campaign" : "Create campaign"}</h2>{draft.id && <Button type="button" variant="ghost" onClick={() => { setDraft(emptyCampaign()); setReason(""); }}>New campaign</Button>}</div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Campaign name"><Input value={draft.name} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} maxLength={100} required /></Field>
          <Field label="Benefit type"><div className="flex flex-wrap gap-2"><Button type="button" variant={draft.benefit_type === "recognition" ? "secondary" : "outline"} aria-pressed={draft.benefit_type === "recognition"} onClick={() => setDraft((current) => ({ ...current, benefit_type: "recognition" }))}>Recognition</Button><Button type="button" variant={draft.benefit_type === "promotional_eligibility" ? "secondary" : "outline"} aria-pressed={draft.benefit_type === "promotional_eligibility"} onClick={() => setDraft((current) => ({ ...current, benefit_type: "promotional_eligibility" }))}>Promotional eligibility</Button></div></Field>
        </div>
        <Field label="Description"><Textarea value={draft.description} onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))} rows={2} maxLength={500} /></Field>
        <Field label="Benefit description"><Input value={draft.benefit} onChange={(event) => setDraft((current) => ({ ...current, benefit: event.target.value }))} maxLength={300} required /></Field>
        <div><h3 className="text-xs font-semibold">Eligible service categories (none selected means all)</h3><div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{CATEGORIES.map((category) => <label key={category.id} className="flex items-center gap-2 text-xs"><Checkbox checked={draft.eligible_categories.includes(category.id)} onCheckedChange={(checked) => setDraft((current) => ({ ...current, eligible_categories: checked === true ? [...new Set([...current.eligible_categories, category.id])] : current.eligible_categories.filter((item) => item !== category.id) }))} />{category.name}</label>)}</div></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><NumberField label="Completed booking minimum" value={draft.minimum_completed_bookings} min={0} onChange={(value) => setDraft((current) => ({ ...current, minimum_completed_bookings: value }))} /><NumberField label="Repeat booking minimum" value={draft.minimum_repeat_bookings} min={0} onChange={(value) => setDraft((current) => ({ ...current, minimum_repeat_bookings: value }))} /><NumberField label="Minimum reviews" value={draft.minimum_reviews} min={0} onChange={(value) => setDraft((current) => ({ ...current, minimum_reviews: value }))} /><NumberField label="Minimum rating" value={draft.minimum_rating} min={0} max={5} step={0.1} onChange={(value) => setDraft((current) => ({ ...current, minimum_rating: value }))} /></div>
        <div className="grid gap-3 sm:grid-cols-2"><Field label="Starts (local time)"><Input type="datetime-local" value={draft.starts_at} onChange={(event) => setDraft((current) => ({ ...current, starts_at: event.target.value }))} required /></Field><Field label="Ends (local time)"><Input type="datetime-local" value={draft.ends_at} onChange={(event) => setDraft((current) => ({ ...current, ends_at: event.target.value }))} required /></Field></div>
        <label className="flex items-center gap-2 text-sm"><Checkbox checked={draft.active} onCheckedChange={(checked) => setDraft((current) => ({ ...current, active: checked === true }))} /> Campaign enabled</label>
        <Field label="Reason for change"><Input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} minLength={3} required /></Field>
        <Button type="submit" disabled={busy}><Save className="h-4 w-4" /> Save campaign</Button>
      </form>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid min-w-0 gap-1.5 text-xs font-semibold">{label}{children}</label>;
}

function NumberField({ label, value, onChange, min = 0, max = 1000000, step = 1 }: { label: string; value: number; onChange: (value: number) => void; min?: number; max?: number; step?: number }) {
  return <Field label={label}><Input type="number" value={value} min={min} max={max} step={step} onChange={(event) => onChange(Number(event.target.value))} /></Field>;
}