import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Users, ShieldCheck, CalendarDays, IndianRupee, Clock, TrendingUp } from "lucide-react";

export const Route = createFileRoute("/admin/")({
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
      const [users, pros, pending, bookings, completedBookings] = await Promise.all([
        supabase.from("profiles").select("id", { count: "exact", head: true }),
        supabase
          .from("professionals")
          .select("id", { count: "exact", head: true })
          .eq("verification_status", "approved"),
        supabase
          .from("professionals")
          .select("id", { count: "exact", head: true })
          .eq("verification_status", "pending"),
        supabase.from("bookings").select("id", { count: "exact", head: true }),
        supabase.from("bookings").select("price").eq("status", "completed"),
      ]);
      const revenue = (completedBookings.data ?? []).reduce(
        (s, b: { price: number }) => s + Number(b.price ?? 0),
        0,
      );
      return {
        users: users.count ?? 0,
        pros: pros.count ?? 0,
        pending: pending.count ?? 0,
        bookings: bookings.count ?? 0,
        revenue,
      };
    },
  });

  const stats = [
    { label: "Total users", value: data?.users ?? 0, icon: Users, accent: "from-violet-500/20 to-violet-500/0" },
    { label: "Verified pros", value: data?.pros ?? 0, icon: ShieldCheck, accent: "from-emerald-500/20 to-emerald-500/0" },
    { label: "Pending verifications", value: data?.pending ?? 0, icon: Clock, accent: "from-amber-500/20 to-amber-500/0" },
    { label: "Total bookings", value: data?.bookings ?? 0, icon: CalendarDays, accent: "from-sky-500/20 to-sky-500/0" },
    { label: "Platform revenue", value: `₹${(data?.revenue ?? 0).toLocaleString("en-IN")}`, icon: IndianRupee, accent: "from-fuchsia-500/20 to-fuchsia-500/0" },
    { label: "Active growth", value: data?.users ? `+${data.users}` : "—", icon: TrendingUp, accent: "from-cyan-500/20 to-cyan-500/0" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Platform overview</h1>
        <p className="text-sm text-white/50 mt-1">Live data from your marketplace.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <div
              key={s.label}
              className={`relative overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br ${s.accent} bg-[#101019] p-5`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs uppercase tracking-wider text-white/50 font-medium">
                    {s.label}
                  </p>
                  <p className="text-3xl font-bold mt-2">
                    {isLoading ? <span className="text-white/20">—</span> : s.value}
                  </p>
                </div>
                <span className="grid place-items-center w-9 h-9 rounded-xl bg-white/[0.06] border border-white/[0.08]">
                  <Icon className="w-4 h-4 text-white/80" />
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {data?.pending ? (
        <div className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.04] p-5 flex items-center gap-3">
          <Clock className="w-5 h-5 text-amber-400" />
          <p className="text-sm text-amber-100/90">
            <strong>{data.pending}</strong> professional{data.pending === 1 ? "" : "s"} awaiting your verification.
          </p>
        </div>
      ) : null}
    </div>
  );
}
