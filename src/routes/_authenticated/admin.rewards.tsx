import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Coins, Gift, Plus, Save, Trash2, Search, ShieldCheck, RefreshCw, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth";
import { manageRewards, useAdminRewards, type RewardConfig, type RewardCampaign, type AdminRewardsData } from "@/lib/rewards";
import { RewardsHistory, CustomerRewardHistory } from "@/components/RewardsWallet";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/rewards")({
  component: AdminRewards,
  head: () => ({ meta: [
    { title: "Loyalty & Rewards | ProService Admin" },
    { name: "description", content: "Manage ProService earning rates, booking rewards, campaigns, and audited customer points." },
    { property: "og:title", content: "Loyalty & Rewards | ProService Admin" },
    { property: "og:description", content: "Manage ProService earning rates, booking rewards, campaigns, and audited customer points." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
});

function AdminRewards() {
  const { isAdmin } = useAuth();
  const { data, error, isLoading, refetch } = useAdminRewards(isAdmin);
  const qc = useQueryClient();
  const [tab, setTab] = useState("settings");
  const [busy, setBusy] = useState(false);
  const save = async (action: string, input: Record<string, unknown>) => {
    setBusy(true);
    try {
      const result = await manageRewards(action, input);
      qc.setQueryData(["admin-rewards"], result);
      qc.invalidateQueries({ queryKey: ["rewards"] });
      qc.invalidateQueries({ queryKey: ["reward-history"] });
      toast.success("Rewards updated");
      return true;
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not update rewards"); return false; }
    finally { setBusy(false); }
  };
  if (!isAdmin) return null;
  if (isLoading) return <p className="text-sm text-muted-foreground">Loading loyalty accounts…</p>;
  if (error || !data) return <div><p className="text-destructive">Could not load rewards controls.</p><Button onClick={() => refetch()} variant="outline" className="mt-4"><RefreshCw className="h-4 w-4" /> Retry</Button></div>;
  return <div className="min-w-0 max-w-5xl space-y-6">
    <div><h1 className="text-2xl font-bold">Loyalty & Rewards</h1><p className="mt-1 text-sm text-muted-foreground">Customer rewards and audited points activity</p></div>
    <div className="grid grid-cols-2 gap-4 border-y border-border py-5 sm:grid-cols-4">{[{ label: "Points issued", value: data.total_issued }, { label: "Points redeemed", value: data.total_redeemed }, { label: "Available points", value: data.accounts.reduce((s, a) => s + a.balance, 0) }, { label: "Reward accounts", value: data.accounts.length }].map(s => <div key={s.label}><Coins className="h-5 w-5 text-primary" /><p className="mt-2 text-xl font-bold">{s.value.toLocaleString()}</p><p className="text-xs text-muted-foreground">{s.label}</p></div>)}</div>
    <div role="tablist" aria-label="Rewards management" className="flex flex-wrap gap-1 border-b border-border pb-3">{[{ id: "settings", label: "Rules", Icon: Save }, { id: "accounts", label: "Customers", Icon: Search }, { id: "campaigns", label: "Campaigns", Icon: Gift }, { id: "audit", label: "Audit log", Icon: History }].map(({ id, label, Icon }) => <Button key={id} role="tab" aria-selected={tab === id} variant={tab === id ? "secondary" : "ghost"} onClick={() => setTab(id)}><Icon className="h-4 w-4" />{label}</Button>)}</div>
    {tab === "settings" && <ConfigForm key={JSON.stringify(data.config)} config={data.config} busy={busy} save={save} />}
    {tab === "accounts" && <Accounts data={data} busy={busy} save={save} />}
    {tab === "campaigns" && <Campaigns campaigns={data.campaigns} busy={busy} save={save} />}
    {tab === "audit" && <div>{data.audit.length === 0 ? <p className="text-sm text-muted-foreground">No Admin changes yet.</p> : data.audit.map(a => <div key={a.id} className="border-b border-border py-4"><p className="text-sm font-semibold capitalize">{a.action.replaceAll("_", " ")}</p><p className="mt-1 break-words text-sm">{a.reason}</p><p className="mt-1 break-all text-xs text-muted-foreground">{new Date(a.created_at).toLocaleString()} · Actor #{a.actor_id.slice(0, 8)}</p></div>)}</div>}
  </div>;
}

type SaveAction = (action: string, input: Record<string, unknown>) => Promise<boolean>;
function NumberField({ label, value, onChange, min = 0, max = 1000000, step = 1 }: { label: string; value: number; onChange: (value: number) => void; min?: number; max?: number; step?: number }) {
  return <label className="grid min-w-0 gap-2 text-xs font-medium">{label}<Input type="number" value={value} min={min} max={max} step={step} required onChange={e => onChange(Number(e.target.value))} /></label>;
}
function Reason({ value, onChange }: { value: string; onChange: (v: string) => void }) { return <label className="grid gap-2 text-xs font-medium">Reason for change<Input aria-label="Reason for change" value={value} onChange={e => onChange(e.target.value)} required minLength={3} maxLength={500} /></label>; }

function ConfigForm({ config, busy, save }: { config: RewardConfig; busy: boolean; save: SaveAction }) {
  const [draft, setDraft] = useState(config);
  const [reason, setReason] = useState("");
  const submit = (e: FormEvent) => { e.preventDefault(); void save("config", { config: draft, reason }); };
  return <form onSubmit={submit} className="space-y-6">
    <div className="flex flex-wrap gap-6"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.enabled} onChange={e => setDraft({ ...draft, enabled: e.target.checked })} /> Rewards enabled</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.restore_on_cancel} onChange={e => setDraft({ ...draft, restore_on_cancel: e.target.checked })} /> Return unexpired points on cancellation</label></div>
    <div className="grid gap-4 sm:grid-cols-3"><NumberField label="Points earned per unit" value={draft.points_per_unit} min={1} max={10000} onChange={v => setDraft({ ...draft, points_per_unit: v })} /><NumberField label="Eligible service unit (₹)" value={draft.unit_value} min={0.01} step={0.01} onChange={v => setDraft({ ...draft, unit_value: v })} /><NumberField label="New-point expiry (days; 0 = no expiry)" value={draft.expiry_days} max={3650} onChange={v => setDraft({ ...draft, expiry_days: v })} /></div>
    <section><h2 className="mb-3 text-lg font-bold">Redemption options</h2><div className="space-y-3">{draft.options.map((o, i) => <div key={o.id} className="grid grid-cols-[1fr_1fr_auto] items-end gap-3"><NumberField label="Points required" value={o.points} min={1} onChange={v => setDraft({ ...draft, options: draft.options.map((x, n) => n === i ? { ...x, points: v } : x) })} /><NumberField label="Discount (₹)" value={o.discount} min={0.01} max={100000} step={0.01} onChange={v => setDraft({ ...draft, options: draft.options.map((x, n) => n === i ? { ...x, discount: v } : x) })} /><Button type="button" size="icon" variant="ghost" disabled={draft.options.length <= 1} aria-label={`Remove reward ${i + 1}`} onClick={() => setDraft({ ...draft, options: draft.options.filter((_, n) => n !== i) })}><Trash2 className="h-4 w-4" /></Button></div>)}</div><Button type="button" variant="outline" disabled={draft.options.length >= 20} className="mt-3" onClick={() => setDraft({ ...draft, options: [...draft.options, { id: crypto.randomUUID(), points: 100, discount: 10 }] })}><Plus className="h-4 w-4" /> Add reward</Button></section>
    <Reason value={reason} onChange={setReason} /><Button disabled={busy} type="submit"><Save className="h-4 w-4" /> Save reward rules</Button>
  </form>;
}

function Accounts({ data, busy, save }: { data: AdminRewardsData; busy: boolean; save: SaveAction }) {
  const [query, setQuery] = useState("");
  const [target, setTarget] = useState("");
  const [points, setPoints] = useState(0);
  const [reason, setReason] = useState("");
  const [bookingId, setBookingId] = useState("");
  const [refunded, setRefunded] = useState(0);
  const [blocked, setBlocked] = useState(true);
  const selected = data.accounts.find(a => a.user_id === target);
  return <div className="space-y-6">
    <label className="grid gap-2 text-xs font-medium">Search customers<Input aria-label="Search reward customers" value={query} onChange={e => setQuery(e.target.value)} /></label>
    <div className="space-y-2">{data.accounts.filter(a => `${a.name ?? ""} ${a.user_id}`.toLowerCase().includes(query.toLowerCase())).map(a => <Button key={a.user_id} variant={target === a.user_id ? "secondary" : "outline"} className="h-auto w-full justify-between gap-3 whitespace-normal py-3 text-left" onClick={() => setTarget(a.user_id)}><span className="min-w-0"><span className="block font-semibold">{a.name || "Customer"}</span><span className="block text-xs text-muted-foreground">#{a.user_id.slice(0, 8)}{a.suspended ? " · Suspended" : ""}{a.debt_points > 0 ? ` · ${a.debt_points} recovery points` : ""}</span></span><span className="shrink-0 text-primary">{a.balance.toLocaleString()} pts</span></Button>)}{data.accounts.length === 0 && <p className="text-sm text-muted-foreground">No reward accounts yet.</p>}</div>
    <form onSubmit={e => { e.preventDefault(); void save("adjust", { user_id: target, points, reason }); }} className="space-y-4 border-y border-border py-5"><h2 className="text-lg font-bold">Customer controls</h2><label className="grid gap-2 text-xs font-medium">Customer account ID<Input aria-label="Customer account ID" value={target} onChange={e => setTarget(e.target.value)} required /></label><NumberField label="Points adjustment (negative removes points)" value={points} min={-1000000} onChange={setPoints} /><Reason value={reason} onChange={setReason} /><div className="flex flex-wrap gap-3"><Button disabled={busy || points === 0}><Coins className="h-4 w-4" /> Adjust points</Button><Button type="button" variant="outline" disabled={busy || !selected || reason.trim().length < 3} onClick={() => save("suspend", { user_id: target, suspended: !selected?.suspended, reason })}><ShieldCheck className="h-4 w-4" />{selected?.suspended ? "Enable account" : "Suspend account"}</Button></div></form>
    <section><h2 className="text-lg font-bold">{target ? "Customer" : "Recent"} points history</h2>{target ? <CustomerRewardHistory key={target} userId={target} /> : <RewardsHistory transactions={data.transactions} />}</section>
    <form onSubmit={e => { e.preventDefault(); void save("eligibility", { booking_id: bookingId, refunded_amount: refunded, blocked, reason }); }} className="space-y-4 border-t border-border pt-5"><h2 className="text-lg font-bold">Booking eligibility review</h2><label className="grid gap-2 text-xs font-medium">Booking ID<Input value={bookingId} onChange={e => setBookingId(e.target.value)} required /></label><NumberField label="Refunded service amount (₹)" value={refunded} step={0.01} onChange={setRefunded} /><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={blocked} onChange={e => setBlocked(e.target.checked)} /> Block rewards for this booking</label><Reason value={reason} onChange={setReason} /><Button disabled={busy}><ShieldCheck className="h-4 w-4" /> Save eligibility review</Button></form>
  </div>;
}

function Campaigns({ campaigns, busy, save }: { campaigns: RewardCampaign[]; busy: boolean; save: SaveAction }) {
  const empty = { id: "", name: "", kind: "milestone" as RewardCampaign["kind"], points: 50, every_n: 5, max_per_customer: 1, starts_at: new Date().toISOString().slice(0, 16), ends_at: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 16), active: true };
  const [draft, setDraft] = useState(empty);
  const [reason, setReason] = useState("");
  return <div className="space-y-6"><div className="grid gap-3 sm:grid-cols-2">{campaigns.map(c => <div key={c.id} className="rounded-lg border border-border p-4"><p className="font-semibold">{c.name}</p><p className="mt-1 text-xs text-muted-foreground">{c.points} pts · {c.kind} · {c.active ? "Enabled" : "Disabled"}</p><p className="mt-1 text-xs text-muted-foreground">Limit: {c.max_per_customer} per customer · Ends {new Date(c.ends_at).toLocaleDateString()}</p><Button variant="ghost" onClick={() => setDraft({ ...c, starts_at: c.starts_at.slice(0, 16), ends_at: c.ends_at.slice(0, 16) })} className="mt-2">Edit campaign</Button></div>)}</div>
    <form className="space-y-4 border-t border-border pt-5" onSubmit={async e => { e.preventDefault(); if (await save("campaign", { ...draft, starts_at: `${draft.starts_at}:00Z`, ends_at: `${draft.ends_at}:00Z`, reason })) { setDraft(empty); setReason(""); } }}><div className="flex items-center justify-between"><h2 className="text-lg font-bold">{draft.id ? "Edit campaign" : "New campaign"}</h2>{draft.id && <Button variant="ghost" type="button" onClick={() => setDraft(empty)}><Plus className="h-4 w-4" /> New</Button>}</div><label className="grid gap-2 text-xs font-medium">Campaign name<Input value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} required maxLength={100} /></label><label className="grid gap-2 text-xs font-medium">Campaign type<select className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm" value={draft.kind} onChange={e => setDraft({ ...draft, kind: e.target.value as RewardCampaign["kind"] })}><option value="first">First completed booking</option><option value="repeat">Repeat completed bookings</option><option value="milestone">Completed-booking milestone</option><option value="bonus">Limited bonus campaign</option></select></label><div className="grid gap-3 sm:grid-cols-3"><NumberField label="Bonus points" value={draft.points} min={1} max={100000} onChange={v => setDraft({ ...draft, points: v })} /><NumberField label="Milestone booking interval" value={draft.every_n} min={1} max={1000} onChange={v => setDraft({ ...draft, every_n: v })} /><NumberField label="Maximum awards per customer" value={draft.max_per_customer} min={1} max={100} onChange={v => setDraft({ ...draft, max_per_customer: v })} /></div><div className="grid gap-3 sm:grid-cols-2">{(["starts_at", "ends_at"] as const).map(key => <label key={key} className="grid gap-2 text-xs font-medium">{key === "starts_at" ? "Starts (UTC)" : "Ends (UTC)"}<Input type="datetime-local" value={draft[key]} onChange={e => setDraft({ ...draft, [key]: e.target.value })} required /></label>)}</div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.active} onChange={e => setDraft({ ...draft, active: e.target.checked })} /> Campaign enabled</label><Reason value={reason} onChange={setReason} /><Button disabled={busy}><Save className="h-4 w-4" /> Save campaign</Button></form></div>;
}