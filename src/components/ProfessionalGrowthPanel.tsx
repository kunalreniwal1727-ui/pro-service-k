import { useMemo } from "react";
import { Award, BarChart3, BriefcaseBusiness, CalendarDays, CircleHelp, IndianRupee, Repeat2, Star, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMyProfessionalGrowth } from "@/lib/growth";

function serviceDates() {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 29);
  const format = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return { from: format(start), to: format(end) };
}

function money(value: number) {
  return `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function ProfessionalGrowthPanel({ professionalId }: { professionalId: string }) {
  const dates = useMemo(serviceDates, []);
  const { data, isLoading, isError, refetch } = useMyProfessionalGrowth(professionalId, dates.from, dates.to);

  if (isLoading) return <div className="space-y-4" aria-label="Loading professional growth"><div className="h-24 animate-pulse bg-muted" /><div className="h-36 animate-pulse bg-muted" /></div>;
  if (isError || !data) {
    return <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border py-6"><p className="text-sm text-muted-foreground">Your growth information couldn’t be loaded.</p><Button variant="outline" onClick={() => { void refetch(); }}>Try again</Button></div>;
  }

  const { metrics } = data;
  const stats = [
    { label: "Completed jobs", value: metrics.completed_bookings_all_time.toLocaleString(), Icon: BriefcaseBusiness },
    { label: "Repeat customers", value: metrics.repeat_customers.toLocaleString(), Icon: UsersRound },
    { label: "Repeat bookings", value: metrics.repeat_bookings_all_time.toLocaleString(), Icon: Repeat2 },
    { label: "Cancelled bookings", value: metrics.cancelled_bookings.toLocaleString(), Icon: CircleHelp },
    { label: "Customer rating", value: metrics.review_count > 0 ? `${metrics.average_rating.toFixed(1)} / 5` : "No reviews yet", Icon: Star },
  ];
  const maxMonthly = Math.max(1, ...data.monthly.map((entry) => entry.completed_bookings));

  return (
    <div className="space-y-7">
      <header className="border-b border-border pb-4">
        <h1 className="text-2xl font-extrabold">ProService Professional Growth Program</h1>
        <p className="mt-1 text-sm text-muted-foreground">Progress and earnings from your real ProService booking and review records.</p>
      </header>

      {data.tier ? (
        <section className="flex flex-wrap items-start justify-between gap-5 border-y border-primary/20 bg-sage px-4 py-5 sm:px-6">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-xs font-bold uppercase text-primary"><Award className="h-4 w-4" /> Current level</p>
            <h2 className="mt-2 text-2xl font-extrabold">{data.tier.name}</h2>
            <p className="mt-1 text-sm text-muted-foreground">Levels use verified status, completed services, actual reviews, and returning customers.</p>
          </div>
          {data.next_tier ? (
            <div className="min-w-0 max-w-sm">
              <p className="text-xs font-semibold">Next: {data.next_tier.name}</p>
              <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                <li>{Math.max(0, data.next_tier.min_completed - metrics.completed_bookings_all_time)} more completed service{data.next_tier.min_completed - metrics.completed_bookings_all_time === 1 ? "" : "s"} required</li>
                {data.next_tier.min_repeat_bookings > metrics.repeat_bookings_all_time && <li>{data.next_tier.min_repeat_bookings - metrics.repeat_bookings_all_time} more repeat booking{data.next_tier.min_repeat_bookings - metrics.repeat_bookings_all_time === 1 ? "" : "s"}</li>}
                {data.next_tier.min_reviews > metrics.review_count && <li>{data.next_tier.min_reviews - metrics.review_count} more verified review{data.next_tier.min_reviews - metrics.review_count === 1 ? "" : "s"}</li>}
                {data.next_tier.min_rating > metrics.average_rating && <li>Maintain a rating of {data.next_tier.min_rating.toFixed(1)} or higher</li>}
              </ul>
            </div>
          ) : <p className="text-sm font-semibold text-primary">Top configured level reached</p>}
        </section>
      ) : (
        <section className="flex items-start gap-3 border-y border-warning/30 py-4">
          <CircleHelp className="mt-0.5 h-5 w-5 shrink-0 text-warning-foreground" />
          <div><h2 className="font-bold">Growth levels require an approved professional profile</h2><p className="mt-1 text-sm text-muted-foreground">Your booking and review history remains available while verification is pending.</p></div>
        </section>
      )}

      {data.tier && data.tier.benefits.length > 0 && (
        <section>
          <h2 className="font-bold">Your level benefits</h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">{data.tier.benefits.map((benefit) => <li key={benefit} className="border-b border-border py-2 text-sm">{benefit}</li>)}</ul>
          <p className="mt-2 text-xs text-muted-foreground">Benefits describe eligibility and recognition; they do not guarantee bookings or earnings.</p>
        </section>
      )}

      <section>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map(({ label, value, Icon }) => <div key={label} className="min-w-0 border-b border-border py-3"><div className="flex items-center gap-2 text-primary"><Icon className="h-4 w-4" /><span className="text-xs font-semibold">{label}</span></div><p className="mt-2 break-words text-2xl font-extrabold">{value}</p></div>)}
        </div>
      </section>

      <section className="space-y-4 border-y border-border py-5">
        <div><h2 className="font-bold">Performance & commission</h2><p className="mt-1 text-xs text-muted-foreground">Completed services dated {metrics.period_from} to {metrics.period_to}. Estimated net is service value minus recorded commission; it is not a payout confirmation.</p></div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Pending opportunities" value={metrics.pending_bookings.toLocaleString()} Icon={CalendarDays} />
          <Metric label="Gross service value" value={money(metrics.gross_service_value)} Icon={IndianRupee} />
          <Metric label="Recorded platform commission" value={money(metrics.platform_commission)} Icon={BarChart3} />
          <Metric label="Estimated net before settlement" value={money(metrics.estimated_net_before_settlement)} Icon={IndianRupee} />
        </div>
        {metrics.commission_data_incomplete_count > 0 && <p role="status" className="text-xs text-warning-foreground">Commission records are incomplete for {metrics.commission_data_incomplete_count} completed booking{metrics.commission_data_incomplete_count === 1 ? "" : "s"} in this period.</p>}
        <p className="text-xs text-muted-foreground">This view reports recorded booking amounts and fees only. Payment status is tracked separately.</p>
      </section>

      <section>
        <h2 className="font-bold">Monthly completed services</h2>
        {data.monthly.length === 0 ? <p className="mt-3 border-y border-border py-5 text-sm text-muted-foreground">No completed services were recorded in this period.</p> : (
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
            {data.monthly.map((month) => <div key={month.month} className="min-w-0 border-b border-border pb-3">
              <div className="flex h-24 items-end border-b border-border"><div role="img" aria-label={`${month.completed_bookings} completed bookings in ${month.month}`} className="w-full bg-primary" style={{ height: `${Math.max(8, (month.completed_bookings / maxMonthly) * 100)}%` }} /></div>
              <p className="mt-2 text-xs font-semibold">{month.month}</p>
              <p className="text-xs text-muted-foreground">{month.completed_bookings} jobs · {month.repeat_bookings} repeat</p>
            </div>)}
          </div>
        )}
      </section>

      {data.eligible_campaigns.length > 0 && (
        <section className="space-y-3 border-t border-border pt-5">
          <h2 className="font-bold">Eligible growth opportunities</h2>
          {data.eligible_campaigns.map((campaign) => <article key={campaign.id} className="border-b border-border py-3"><h3 className="font-semibold">{campaign.name}</h3>{campaign.description && <p className="mt-1 text-sm text-muted-foreground">{campaign.description}</p>}<p className="mt-1 text-xs text-primary">{campaign.benefit} · Ends {new Date(campaign.ends_at).toLocaleDateString()}</p></article>)}
        </section>
      )}

      <p className="border-t border-border pt-4 text-xs text-muted-foreground">Why work through ProService? Build a verified reputation, receive repeat booking requests, keep organized service records, and become eligible for promotional opportunities. No outcome is guaranteed.</p>
    </div>
  );
}

function Metric({ label, value, Icon }: { label: string; value: string; Icon: typeof IndianRupee }) {
  return <div className="min-w-0 border-b border-border py-3"><div className="flex items-center gap-2 text-primary"><Icon className="h-4 w-4" /><span className="text-xs font-semibold">{label}</span></div><p className="mt-2 break-words text-xl font-bold">{value}</p></div>;
}