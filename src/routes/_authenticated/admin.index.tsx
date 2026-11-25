import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Users, ShieldCheck, CalendarDays, Coins, Clock, Activity } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/admin/")({
  component: AdminDashboard,
  head: () => ({
    meta: [
      { title: "Marketplace Overview | ProService Admin" },
      { name: "description", content: "Review live marketplace users, professional approvals, bookings, and revenue." },
      { property: "og:title", content: "Marketplace Overview | ProService Admin" },
      { property: "og:description", content: "Review live marketplace users, professional approvals, bookings, and revenue." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function AdminDashboard() {
  const { data, isLoading } = useQuery({
    queryKey: ["admin-stats"],
    queryFn: async () => {
      const [users, pros, pending, active, bookings, completedBookings] = await Promise.all([
        supabase.from("profiles").select("id", { count: "exact", head: true }),
        supabase
          .from("professionals")
          .select("id", { count: "exact", head: true })
          .eq("verification_status", "approved"),
        supabase
          .from("professionals")
          .select("id", { count: "exact", head: true })
          .eq("verification_status", "pending"),
        supabase
          .from("professionals")
          .select("id", { count: "exact", head: true })
          .eq("verification_status", "approved")
          .eq("available", true),
        supabase.from("bookings").select("id", { count: "exact", head: true }),
        supabase.from("bookings").select("platform_fee").eq("status", "completed"),
      ]);
      const errors = [users.error, pros.error, pending.error, active.error, bookings.error, completedBookings.error];
      const failed = errors.find((error) => error);
      if (failed) throw failed;
      const commission = (completedBookings.data ?? []).reduce(
        (sum, booking) => sum + Number(booking.platform_fee ?? 0),
        0,
      );
      return {
        users: users.count ?? 0,
        pros: pros.count ?? 0,
        pending: pending.count ?? 0,
        active: active.count ?? 0,
        bookings: bookings.count ?? 0,
        commission,
      };
    },
  });

  const stats = [
    { label: "Total users", value: data?.users ?? 0, icon: Users, accent: "from-primary/20 to-primary/0" },
    { label: "Verified pros", value: data?.pros ?? 0, icon: ShieldCheck, accent: "from-success/20 to-success/0" },
    { label: "Pending verifications", value: data?.pending ?? 0, icon: Clock, accent: "from-warning/20 to-warning/0" },
    { label: "Total bookings", value: data?.bookings ?? 0, icon: CalendarDays, accent: "from-primary/20 to-primary/0" },
    { label: "Recorded commission", value: `₹${(data?.commission ?? 0).toLocaleString("en-IN")}`, icon: Coins, accent: "from-primary/20 to-primary/0" },
    { label: "Active professionals", value: data?.active ?? 0, icon: Activity, accent: "from-success/20 to-success/0" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
        <h1 className="text-2xl font-bold tracking-normal">Platform overview</h1>
        <p className="text-sm text-muted-foreground mt-1">Live data from your marketplace.</p>
        </div>
        <Button asChild variant="outline"><Link to="/admin/growth">Growth & Operations <Activity className="h-4 w-4" /></Link></Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <div
              key={s.label}
              className={`relative overflow-hidden rounded-lg border border-border bg-gradient-to-br ${s.accent} bg-surface p-5`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs uppercase tracking-normalr text-muted-foreground font-medium">
                    {s.label}
                  </p>
                  <p className="text-3xl font-bold mt-2">
                    {isLoading ? <span className="text-muted-foreground">—</span> : s.value}
                  </p>
                </div>
                <span className="grid place-items-center w-9 h-9 rounded-lg bg-secondary border border-border">
                  <Icon className="w-4 h-4 text-muted-foreground" />
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {data?.pending ? (
        <div className="rounded-lg border border-warning/20 bg-warning/[0.04] p-5 flex items-center gap-3">
          <Clock className="w-5 h-5 text-warning-foreground" />
          <p className="text-sm text-warning-foreground">
            <strong>{data.pending}</strong> professional{data.pending === 1 ? "" : "s"} awaiting your verification.
          </p>
        </div>
      ) : null}
    </div>
  );
}
