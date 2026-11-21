import { Link } from "@tanstack/react-router";
import { Gift, ArrowRight, Coins, History, ShieldAlert, RefreshCw, CalendarClock } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { useRewards, useRewardHistory, rewardIsAvailable, type RewardOption, type RewardTransaction } from "@/lib/rewards";

export function RewardsHistory({ transactions }: { transactions: RewardTransaction[] }) {
  const [limit, setLimit] = useState(10);
  return <div className="min-w-0">
    {transactions.length === 0 ? <p className="py-8 text-sm text-muted-foreground">No reward transactions yet.</p> : transactions.slice(0, limit).map(t =>
      <div key={t.id} className="flex items-start justify-between gap-3 border-b border-border py-4">
        <div className="min-w-0"><p className="break-words text-sm font-medium">{t.reason}</p><p className="mt-1 text-xs text-muted-foreground">{new Date(t.created_at).toLocaleDateString()} · {t.kind}{t.booking_id ? ` · #${t.booking_id.slice(0, 8)}` : ""}</p>{t.expires_at && t.points > 0 && <p className="mt-1 text-xs text-muted-foreground">Expires {new Date(t.expires_at).toLocaleDateString()}</p>}</div>
        <span className={`shrink-0 text-sm font-bold ${t.points > 0 ? "text-primary" : "text-muted-foreground"}`}>{t.points > 0 ? "+" : ""}{t.points.toLocaleString()} pts</span>
      </div>)}
    {transactions.length > limit && <Button variant="ghost" className="mt-3" onClick={() => setLimit(limit + 10)}>Show more <ArrowRight className="h-4 w-4" /></Button>}
  </div>;
}

export function CustomerRewardHistory({ userId }: { userId: string }) {
  const [offset, setOffset] = useState(0);
  const { data, error, isLoading } = useRewardHistory(userId, offset);
  if (isLoading) return <p className="py-4 text-sm text-muted-foreground">Loading points history…</p>;
  if (error || !data) return <p className="py-4 text-sm text-destructive">Could not load points history.</p>;
  return <div><RewardsHistory key={offset} transactions={data.transactions} /><div className="mt-3 flex items-center gap-3"><Button variant="outline" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 25))}>Previous</Button><span className="text-xs text-muted-foreground">{data.total === 0 ? 0 : offset + 1}–{Math.min(offset + 25, data.total)} of {data.total}</span><Button variant="outline" disabled={offset + 25 >= data.total} onClick={() => setOffset(offset + 25)}>Next</Button></div></div>;
}

export function RewardPicker({ value, onChange, bookingValue, enabled }: {
  value: string; onChange: (id: string) => void; bookingValue: number; enabled: boolean;
}) {
  const { user } = useAuth();
  const { data, isLoading, error } = useRewards(user?.id, enabled);
  if (!user) return null;
  if (isLoading) return <p className="text-xs text-muted-foreground">Loading rewards…</p>;
  if (error) return <p className="text-xs text-muted-foreground">Rewards unavailable. You can still book without a reward.</p>;
  if (!data?.config.enabled || data.account.suspended || data.account.debt_points > 0) return null;
  return <fieldset className="space-y-2">
    <legend className="mb-2 flex items-center gap-2 text-sm font-semibold"><Gift className="h-4 w-4 text-primary" /> Redeem points <span className="ml-1 text-xs font-normal text-muted-foreground">{data.account.balance.toLocaleString()} available</span></legend>
    <select aria-label="Booking reward" value={value} onChange={e => onChange(e.target.value)} className="h-11 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-sm">
      <option value="">No reward applied</option>
      {data.config.options.map(o => <option key={o.id} value={o.id} disabled={!rewardIsAvailable(o, data.account.balance, bookingValue)}>{o.points} pts — Save ₹{o.discount}{data.account.balance < o.points ? " (more points needed)" : o.discount > bookingValue ? " (booking too small)" : ""}</option>)}
    </select>
  </fieldset>;
}

export function RewardsWallet() {
  const { user } = useAuth();
  const { data, isLoading, error, refetch } = useRewards(user?.id);
  if (isLoading) return <p className="py-10 text-sm text-muted-foreground">Loading your rewards…</p>;
  if (error || !data) return <div className="py-10"><p className="text-sm text-destructive">Could not load your rewards.</p><Button onClick={() => refetch()} variant="outline" className="mt-3"><RefreshCw className="h-4 w-4" /> Retry</Button></div>;
  const { account, config } = data;
  const options = [...config.options].sort((a, b) => a.points - b.points);
  const next = options.find(o => o.points > account.balance);
  const target = next?.points ?? options.at(-1)?.points ?? 1;
  const usable = config.enabled && !account.suspended && account.debt_points === 0;
  return <div className="min-w-0 space-y-8">
    <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-extrabold">Your Rewards</h1><Button variant="ghost" size="icon" aria-label="Refresh rewards" onClick={() => refetch()}><RefreshCw className="h-4 w-4" /></Button></div>
    {!usable && <div className="flex items-start gap-3 border-l-2 border-warning bg-warning/10 p-4 text-sm"><ShieldAlert className="h-5 w-5 shrink-0" /><p>{account.suspended ? "Your reward account is under review. Existing bookings are unaffected." : account.debt_points > 0 ? `${account.debt_points} points are awaiting recovery after a refunded or ineligible booking. Future earnings clear this amount first.` : "Rewards are currently paused. Your existing points remain in your account."}</p></div>}
    <div className="border-b border-border bg-sage py-6 px-4 sm:px-6">
      <div className="flex items-center gap-2 text-sm font-semibold text-primary"><Coins className="h-5 w-5" /> Available points</div>
      <p className="mt-2 break-words text-5xl font-extrabold text-primary">{account.balance.toLocaleString()}</p>
      <div className="mt-5 grid grid-cols-2 gap-5 sm:grid-cols-3">{[{ label: "Lifetime earned", value: account.lifetime_earned }, { label: "Points redeemed", value: account.redeemed }, { label: "Pending points", value: data.pending_points }].map(s => <div key={s.label}><p className="text-lg font-bold">{s.value.toLocaleString()}</p><p className="text-xs text-muted-foreground">{s.label}</p></div>)}</div>
      {data.next_expiry && <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground"><CalendarClock className="h-4 w-4" /> Next expiry: {new Date(data.next_expiry).toLocaleDateString()}</p>}
    </div>
    <section><div className="mb-3 flex items-center gap-2"><Gift className="h-5 w-5 text-primary" /><h2 className="text-lg font-bold">Redeemable rewards</h2></div>
      <div className="grid gap-3 sm:grid-cols-3">{options.map(o => <RewardCard key={o.id} option={o} balance={account.balance} usable={usable} />)}</div>
      <div className="mt-5"><div className="flex justify-between gap-3 text-xs"><span>{next ? `${next.points - account.balance} points to your next reward` : "Your highest reward is within reach"}</span><span>{Math.min(account.balance, target)} / {target}</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${Math.min(100, account.balance / target * 100)}%` }} /></div></div>
    </section>
    <section className="border-y border-border py-5"><h2 className="text-lg font-bold">Earn more points</h2><p className="mt-2 text-sm text-muted-foreground">Earn {config.points_per_unit} points for every ₹{config.unit_value} of eligible completed service value. Platform fees, reward discounts, and refunded amounts do not earn points.</p><p className="mt-2 text-xs text-muted-foreground">Pending points are estimates, not available to spend.{config.expiry_days > 0 ? ` New points expire after ${config.expiry_days} days.` : " Points do not currently expire."} {config.restore_on_cancel ? "Cancelled or rejected bookings return unexpired redeemed points." : "Redeemed points are not returned on cancellation."}</p><Button asChild className="mt-4 h-auto min-h-11 whitespace-normal"><Link to="/services">Book a Service & Earn Rewards <ArrowRight className="h-4 w-4 shrink-0" /></Link></Button></section>
    {data.campaigns.length > 0 && <section><h2 className="mb-3 text-lg font-bold">Active rewards</h2><div className="grid gap-3 sm:grid-cols-2">{data.campaigns.map(c => <div key={c.id} className="rounded-lg border border-border p-4"><p className="font-bold">{c.name}</p><p className="mt-2 text-sm text-primary">+{c.points} bonus points</p><p className="mt-1 text-xs text-muted-foreground">{c.kind === "first" ? "First completed booking" : c.kind === "milestone" ? `Every ${c.every_n} completed bookings` : c.kind === "repeat" ? "Repeat completed bookings" : "Eligible completed bookings"} · Up to {c.max_per_customer} award{c.max_per_customer === 1 ? "" : "s"} per customer</p><p className="mt-2 text-xs text-muted-foreground">Ends {new Date(c.ends_at).toLocaleDateString()}</p></div>)}</div></section>}
    <section><h2 className="flex items-center gap-2 text-lg font-bold"><History className="h-5 w-5 text-primary" /> Points history</h2>{user && <CustomerRewardHistory userId={user.id} />}</section>
  </div>;
}

function RewardCard({ option, balance, usable }: { option: RewardOption; balance: number; usable: boolean }) {
  const unlocked = usable && balance >= option.points;
  return <div className={`min-w-0 rounded-lg border p-4 ${unlocked ? "border-primary/30 bg-sage" : "border-border bg-card"}`}><Gift className="h-6 w-6 text-primary" /><p className="mt-3 text-xl font-bold">₹{option.discount} off</p><p className="mt-1 text-xs text-muted-foreground">{option.points} points</p>{unlocked ? <Button asChild variant="outline" className="mt-4 w-full"><Link to="/services">Redeem Points <ArrowRight className="h-4 w-4" /></Link></Button> : <p className="mt-4 text-xs text-muted-foreground">{balance < option.points ? `${option.points - balance} more points needed` : "Redemption paused"}</p>}</div>;
}