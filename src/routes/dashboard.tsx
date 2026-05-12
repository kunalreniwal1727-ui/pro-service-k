import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useBookings, useUser, useProfessionals } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Calendar, IndianRupee, Star, TrendingUp, Briefcase, Settings, LayoutDashboard } from "lucide-react";
import { toast } from "sonner";
import { Footer } from "@/components/Footer";

export const Route = createFileRoute("/dashboard")({ component: Dashboard });

const TABS = [
  { id: "overview", label: "Overview", Icon: LayoutDashboard },
  { id: "jobs", label: "My Jobs", Icon: Briefcase },
  { id: "earnings", label: "Earnings", Icon: TrendingUp },
  { id: "reviews", label: "Reviews", Icon: Star },
  { id: "settings", label: "Settings", Icon: Settings },
] as const;

function Dashboard() {
  const [user] = useUser();
  const [bookings, setBookings] = useBookings();
  const [pros] = useProfessionals();
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("overview");

  const stats = useMemo(() => {
    const earnings = bookings.filter((b) => b.status === "completed").reduce((a, b) => a + b.price, 0);
    const upcoming = bookings.filter((b) => b.status === "confirmed" || b.status === "pending").length;
    const completed = bookings.filter((b) => b.status === "completed").length;
    return { earnings, upcoming, completed, total: bookings.length };
  }, [bookings]);

  // 7-day mock chart data based on existing bookings + filler
  const chart = useMemo(() => {
    const days = ["M", "T", "W", "T", "F", "S", "S"];
    const seed = [40, 65, 30, 80, 55, 95, 70];
    return days.map((d, i) => ({ d, v: seed[i] + (bookings.length * 3) % 30 }));
  }, [bookings.length]);

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-6 py-24 text-center">
        <h1 className="text-2xl font-bold">Sign in to view your dashboard</h1>
        <p className="text-muted-foreground mt-2">Track bookings, earnings and reviews in one place.</p>
      </div>
    );
  }

  const updateStatus = (id: string, status: "confirmed" | "completed" | "cancelled") => {
    setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, status } : b)));
    toast.success(`Booking ${status}`);
  };

  return (
    <>
      <section className="max-w-6xl mx-auto px-6">
        <div className="grid md:grid-cols-[220px_1fr] gap-6">
          {/* Sidebar */}
          <aside className="md:sticky md:top-24 md:self-start">
            <div className="rounded-2xl border border-border bg-card p-4 shadow-soft">
              <div className="flex items-center gap-3 pb-4 mb-3 border-b border-border">
                <div className="w-10 h-10 rounded-2xl bg-gradient-primary text-primary-foreground grid place-items-center font-bold">
                  {user.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-sm truncate">{user.name}</p>
                  <p className="text-[11px] text-muted-foreground capitalize">{user.role}</p>
                </div>
              </div>
              <nav className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible scrollbar-hide">
                {TABS.map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    onClick={() => setTab(id)}
                    className={`shrink-0 flex items-center gap-2 px-3 h-10 rounded-xl text-sm font-medium transition ${
                      tab === id ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-secondary"
                    }`}
                  >
                    <Icon className="w-4 h-4" /> {label}
                  </button>
                ))}
              </nav>
            </div>
          </aside>

          <div className="min-w-0">
            {tab === "overview" && (
              <div className="space-y-6 animate-[fade-up_0.3s_ease-out]">
                <div>
                  <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
                    Welcome back, {user.name.split(" ")[0]} 👋
                  </h1>
                  <p className="text-muted-foreground text-sm mt-1">Here's what's happening today.</p>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    { label: "Total earnings", value: `₹${stats.earnings.toLocaleString()}`, Icon: IndianRupee, tone: "text-success", bg: "bg-success/10" },
                    { label: "Upcoming", value: stats.upcoming, Icon: Calendar, tone: "text-primary", bg: "bg-primary/10" },
                    { label: "Completed", value: stats.completed, Icon: Briefcase, tone: "text-foreground", bg: "bg-secondary" },
                    { label: "Total bookings", value: stats.total, Icon: TrendingUp, tone: "text-accent", bg: "bg-accent/10" },
                  ].map((s) => (
                    <div key={s.label} className="rounded-2xl border border-border bg-card p-4 shadow-soft hover-lift">
                      <div className={`w-9 h-9 grid place-items-center rounded-xl ${s.bg} ${s.tone}`}>
                        <s.Icon className="w-4 h-4" />
                      </div>
                      <p className="mt-3 text-2xl font-extrabold">{s.value}</p>
                      <p className="text-xs text-muted-foreground">{s.label}</p>
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl border border-border bg-card p-6 shadow-soft">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold text-muted-foreground uppercase">This week</p>
                      <h3 className="text-xl font-bold mt-1">Activity</h3>
                    </div>
                    <span className="text-xs font-semibold text-success bg-success/10 px-2 py-1 rounded-full">+12%</span>
                  </div>
                  <div className="mt-6 flex items-end gap-2 h-40">
                    {chart.map((c, i) => (
                      <div key={i} className="flex-1 flex flex-col items-center gap-2">
                        <div
                          className="w-full rounded-t-lg bg-gradient-primary opacity-90 hover:opacity-100 transition"
                          style={{ height: `${c.v}%` }}
                        />
                        <span className="text-[10px] text-muted-foreground">{c.d}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <RecentBookings bookings={bookings.slice(0, 4)} onStatus={updateStatus} pros={pros} />
              </div>
            )}

            {tab === "jobs" && (
              <div className="animate-[fade-up_0.3s_ease-out]">
                <h1 className="text-2xl font-extrabold mb-4">My Jobs</h1>
                <RecentBookings bookings={bookings} onStatus={updateStatus} pros={pros} />
              </div>
            )}

            {tab === "earnings" && (
              <div className="animate-[fade-up_0.3s_ease-out]">
                <h1 className="text-2xl font-extrabold mb-4">Earnings</h1>
                <div className="rounded-2xl border border-border bg-gradient-primary text-primary-foreground p-8 shadow-float">
                  <p className="text-sm opacity-80">Total earned</p>
                  <p className="text-5xl font-extrabold mt-2">₹{stats.earnings.toLocaleString()}</p>
                  <p className="text-sm opacity-80 mt-2">Across {stats.completed} completed jobs</p>
                </div>
              </div>
            )}

            {tab === "reviews" && (
              <div className="animate-[fade-up_0.3s_ease-out]">
                <h1 className="text-2xl font-extrabold mb-4">Reviews</h1>
                <div className="rounded-2xl border border-border bg-card p-8 text-center text-muted-foreground">
                  <Star className="w-8 h-8 mx-auto text-warning fill-warning" />
                  <p className="mt-3">Reviews from your customers will appear here.</p>
                </div>
              </div>
            )}

            {tab === "settings" && (
              <div className="animate-[fade-up_0.3s_ease-out]">
                <h1 className="text-2xl font-extrabold mb-4">Settings</h1>
                <div className="rounded-2xl border border-border bg-card p-6 space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Name</span>
                    <span className="font-medium">{user.name}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Email</span>
                    <span className="font-medium">{user.email}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Role</span>
                    <span className="font-medium capitalize">{user.role}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
      <Footer />
    </>
  );
}

function RecentBookings({
  bookings,
  onStatus,
  pros,
}: {
  bookings: ReturnType<typeof useBookings>[0];
  onStatus: (id: string, s: "confirmed" | "completed" | "cancelled") => void;
  pros: ReturnType<typeof useProfessionals>[0];
}) {
  if (bookings.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center">
        <Calendar className="w-8 h-8 mx-auto text-muted-foreground" />
        <p className="mt-3 font-medium">No bookings yet</p>
        <p className="text-sm text-muted-foreground">Book a service to get started.</p>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {bookings.map((b) => {
        const pro = pros.find((p) => p.id === b.proId);
        return (
          <div key={b.id} className="rounded-2xl border border-border bg-card p-4 flex items-center gap-4 shadow-soft hover-lift">
            <img src={pro?.photo ?? "https://i.pravatar.cc/100"} className="w-12 h-12 rounded-2xl object-cover" />
            <div className="flex-1 min-w-0">
              <p className="font-semibold truncate">{b.proName}</p>
              <p className="text-xs text-muted-foreground capitalize">
                {b.category} · {b.date} at {b.time}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="font-bold">₹{b.price}</p>
              <span
                className={`inline-block mt-1 text-[10px] uppercase font-bold tracking-wide px-2 py-0.5 rounded-full ${
                  b.status === "completed"
                    ? "bg-success/15 text-success"
                    : b.status === "confirmed"
                      ? "bg-primary/15 text-primary"
                      : b.status === "cancelled"
                        ? "bg-destructive/15 text-destructive"
                        : "bg-secondary text-muted-foreground"
                }`}
              >
                {b.status}
              </span>
            </div>
            {b.status === "confirmed" && (
              <div className="hidden sm:flex flex-col gap-1">
                <Button size="sm" className="rounded-lg h-8 bg-foreground text-background" onClick={() => onStatus(b.id, "completed")}>
                  Complete
                </Button>
                <Button size="sm" variant="outline" className="rounded-lg h-8" onClick={() => onStatus(b.id, "cancelled")}>
                  Cancel
                </Button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
