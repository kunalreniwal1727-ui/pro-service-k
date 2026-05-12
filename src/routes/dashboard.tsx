import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useMyBookingsQuery, useNotificationsQuery } from "@/lib/queries";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Calendar, IndianRupee, Star, TrendingUp, Briefcase, Settings, LayoutDashboard, Bell } from "lucide-react";
import { toast } from "sonner";
import { Footer } from "@/components/Footer";
import { useQueryClient } from "@tanstack/react-query";
import type { Booking, BookingStatus } from "@/lib/types";

export const Route = createFileRoute("/dashboard")({ component: Dashboard });

const TABS = [
  { id: "overview", label: "Overview", Icon: LayoutDashboard },
  { id: "jobs", label: "My Bookings", Icon: Briefcase },
  { id: "notifications", label: "Notifications", Icon: Bell },
  { id: "earnings", label: "Earnings", Icon: TrendingUp },
  { id: "settings", label: "Settings", Icon: Settings },
] as const;

function Dashboard() {
  const { user, profile } = useAuth();
  const qc = useQueryClient();
  const { data: bookings = [], isLoading } = useMyBookingsQuery(user?.id);
  const { data: notifs = [] } = useNotificationsQuery(user?.id);
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("overview");

  const stats = useMemo(() => {
    const earnings = bookings.filter((b) => b.status === "completed").reduce((a, b) => a + Number(b.price), 0);
    const upcoming = bookings.filter((b) => b.status === "confirmed" || b.status === "pending").length;
    const completed = bookings.filter((b) => b.status === "completed").length;
    return { earnings, upcoming, completed, total: bookings.length };
  }, [bookings]);

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-6 py-24 text-center">
        <h1 className="text-2xl font-bold">Sign in to view your dashboard</h1>
        <p className="text-muted-foreground mt-2">Track bookings, earnings and notifications in one place.</p>
      </div>
    );
  }

  const updateStatus = async (id: string, status: BookingStatus) => {
    const { error } = await supabase.from("bookings").update({ status }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success(`Booking ${status}`);
    qc.invalidateQueries({ queryKey: ["bookings"] });
  };

  const displayName = profile?.name || user.email?.split("@")[0] || "there";

  return (
    <>
      <section className="max-w-6xl mx-auto px-6">
        <div className="grid md:grid-cols-[220px_1fr] gap-6">
          <aside className="md:sticky md:top-24 md:self-start">
            <div className="rounded-2xl border border-border bg-card p-4 shadow-soft">
              <div className="flex items-center gap-3 pb-4 mb-3 border-b border-border">
                <div className="w-10 h-10 rounded-2xl bg-gradient-primary text-primary-foreground grid place-items-center font-bold">
                  {displayName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-sm truncate">{displayName}</p>
                  <p className="text-[11px] text-muted-foreground truncate">{user.email}</p>
                </div>
              </div>
              <nav className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible scrollbar-hide">
                {TABS.map(({ id, label, Icon }) => (
                  <button key={id} onClick={() => setTab(id)}
                    className={`shrink-0 flex items-center gap-2 px-3 h-10 rounded-xl text-sm font-medium transition ${
                      tab === id ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-secondary"
                    }`}>
                    <Icon className="w-4 h-4" /> {label}
                    {id === "notifications" && notifs.filter((n) => !n.read).length > 0 && (
                      <span className="ml-auto text-[10px] bg-destructive text-destructive-foreground rounded-full px-1.5">
                        {notifs.filter((n) => !n.read).length}
                      </span>
                    )}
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
                    Welcome back, {displayName.split(" ")[0]} 👋
                  </h1>
                  <p className="text-muted-foreground text-sm mt-1">Here's your live activity.</p>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    { label: "Total spent", value: `₹${stats.earnings.toLocaleString()}`, Icon: IndianRupee, tone: "text-success", bg: "bg-success/10" },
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

                <RecentBookings bookings={bookings.slice(0, 5)} onStatus={updateStatus} loading={isLoading} />
              </div>
            )}

            {tab === "jobs" && (
              <div className="animate-[fade-up_0.3s_ease-out]">
                <h1 className="text-2xl font-extrabold mb-4">My Bookings</h1>
                <RecentBookings bookings={bookings} onStatus={updateStatus} loading={isLoading} />
              </div>
            )}

            {tab === "notifications" && (
              <div className="animate-[fade-up_0.3s_ease-out]">
                <h1 className="text-2xl font-extrabold mb-4">Notifications</h1>
                {notifs.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center">
                    <Bell className="w-8 h-8 mx-auto text-muted-foreground" />
                    <p className="mt-3 font-medium">No notifications yet</p>
                    <p className="text-sm text-muted-foreground">You'll be notified about your bookings here.</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {notifs.map((n) => (
                      <div key={n.id} className={`rounded-2xl border bg-card p-4 ${!n.read ? "border-primary/40" : "border-border"}`}>
                        <p className="font-semibold text-sm">{n.title}</p>
                        {n.body && <p className="text-xs text-muted-foreground mt-1">{n.body}</p>}
                        <p className="text-[10px] text-muted-foreground mt-2">{new Date(n.created_at).toLocaleString()}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === "earnings" && (
              <div className="animate-[fade-up_0.3s_ease-out]">
                <h1 className="text-2xl font-extrabold mb-4">Earnings & Wallet</h1>
                <div className="rounded-2xl border border-border bg-gradient-primary text-primary-foreground p-8 shadow-float">
                  <p className="text-sm opacity-80">Total spent</p>
                  <p className="text-5xl font-extrabold mt-2">₹{stats.earnings.toLocaleString()}</p>
                  <p className="text-sm opacity-80 mt-2">Across {stats.completed} completed bookings</p>
                </div>
              </div>
            )}

            {tab === "settings" && (
              <div className="animate-[fade-up_0.3s_ease-out]">
                <h1 className="text-2xl font-extrabold mb-4">Settings</h1>
                <div className="rounded-2xl border border-border bg-card p-6 space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Name</span>
                    <span className="font-medium">{displayName}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Email</span>
                    <span className="font-medium">{user.email}</span>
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
  loading,
}: {
  bookings: Booking[];
  onStatus: (id: string, s: BookingStatus) => void;
  loading: boolean;
}) {
  if (loading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map((i) => <div key={i} className="h-20 rounded-2xl bg-muted animate-pulse" />)}
      </div>
    );
  }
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
      {bookings.map((b) => (
        <div key={b.id} className="rounded-2xl border border-border bg-card p-4 flex items-center gap-4 shadow-soft hover-lift">
          {b.professional?.photo_url ? (
            <img src={b.professional.photo_url} className="w-12 h-12 rounded-2xl object-cover" />
          ) : (
            <div className="w-12 h-12 rounded-2xl bg-gradient-primary text-primary-foreground grid place-items-center font-bold">
              {(b.professional?.name ?? "?").charAt(0).toUpperCase()}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="font-semibold truncate">{b.professional?.name ?? "Professional"}</p>
            <p className="text-xs text-muted-foreground capitalize">
              {b.category} · {b.date} at {b.time}
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="font-bold">₹{b.price}</p>
            <span className={`inline-block mt-1 text-[10px] uppercase font-bold tracking-wide px-2 py-0.5 rounded-full ${
              b.status === "completed" ? "bg-success/15 text-success"
                : b.status === "confirmed" ? "bg-primary/15 text-primary"
                : b.status === "cancelled" ? "bg-destructive/15 text-destructive"
                : "bg-secondary text-muted-foreground"
            }`}>{b.status}</span>
          </div>
          {(b.status === "pending" || b.status === "confirmed") && (
            <div className="hidden sm:flex flex-col gap-1">
              {b.status === "confirmed" && (
                <Button size="sm" className="rounded-lg h-8 bg-foreground text-background" onClick={() => onStatus(b.id, "completed")}>
                  Complete
                </Button>
              )}
              <Button size="sm" variant="outline" className="rounded-lg h-8" onClick={() => onStatus(b.id, "cancelled")}>
                Cancel
              </Button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
