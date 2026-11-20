import { createFileRoute, useSearch } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/auth";
import {
  useMyBookingsQuery,
  useNotificationsQuery,
  useProBookingsQuery,
  useMyProRecord,
} from "@/lib/queries";
import { useServerFn } from "@tanstack/react-start";
import { verifyCheckoutSession } from "@/lib/payments.functions";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Calendar, IndianRupee, TrendingUp, Briefcase, Settings, LayoutDashboard, Bell, Inbox, ShieldAlert, Package } from "lucide-react";
import { Footer } from "@/components/Footer";
import { CustomerBookingCard, ProBookingCard, useBookingRealtime } from "@/components/BookingCards";
import { AuthModal } from "@/components/AuthModal";
import { MyDisputesList } from "@/components/MyDisputesList";
import { PackageManager } from "@/components/Packages";
import { ProfileSettings } from "@/components/ProfileSettings";
import { ProEditor } from "@/components/ProEditor";

export const Route = createFileRoute("/dashboard")({
  component: Dashboard,
  head: () => ({
    meta: [
      { title: "Your Dashboard | ProService" },
      { name: "description", content: "Manage your ProService bookings, notifications, professional profile, and account settings." },
      { property: "og:title", content: "Your Dashboard | ProService" },
      { property: "og:description", content: "Manage your ProService bookings, notifications, professional profile, and account settings." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): DashboardSearch => ({
    ...(s.payment === "success" || s.payment === "cancel" ? { payment: s.payment } : {}),
    ...(s.type === "remaining" ? { type: s.type } : {}),
    ...(typeof s.bid === "string" ? { bid: s.bid } : {}),
  }),
});

type DashboardSearch = {
  payment?: "success" | "cancel";
  type?: "remaining";
  bid?: string;
};

function Dashboard() {
  const { user, profile } = useAuth();
  const { data: bookings = [], isLoading } = useMyBookingsQuery(user?.id);
  const { data: notifs = [] } = useNotificationsQuery(user?.id);
  const { data: proRecord } = useMyProRecord(user?.id);
  const isApprovedPro = proRecord?.verification_status === "approved";
  const { data: proBookings = [], isLoading: proLoading } = useProBookingsQuery(
    isApprovedPro ? proRecord?.id : undefined,
  );

  useBookingRealtime(user?.id);

  const search = useSearch({ from: "/dashboard" });
  const verify = useServerFn(verifyCheckoutSession);
  const qc = useQueryClient();
  useEffect(() => {
    if (search.payment === "success" && search.bid && search.type === "remaining") {
      verify({ data: { booking_id: search.bid, type: "remaining" } })
        .then((r) => {
          if (r.paid) {
            toast.success("Payment complete");
            qc.invalidateQueries({ queryKey: ["bookings"] });
          }
        })
        .catch(() => {});
    } else if (search.payment === "cancel") {
      toast.error("Payment cancelled");
    }
  }, [search.payment, search.bid, search.type, verify, qc]);

  const TABS = useMemo(() => {
    const base = [
      { id: "overview", label: "Overview", Icon: LayoutDashboard },
      { id: "jobs", label: "My Bookings", Icon: Briefcase },
    ] as const;
    const proTab = { id: "incoming", label: "Incoming Jobs", Icon: Inbox } as const;
    const packagesTab = { id: "packages", label: "My Packages", Icon: Package } as const;
    const tail = [
      { id: "notifications", label: "Notifications", Icon: Bell },
      { id: "disputes", label: "Reports", Icon: ShieldAlert },
      { id: "earnings", label: "Earnings", Icon: TrendingUp },
      { id: "settings", label: "Settings", Icon: Settings },
    ] as const;
    return isApprovedPro ? [base[0], proTab, base[1], packagesTab, ...tail] : [...base, ...tail];
  }, [isApprovedPro]);

  const [tab, setTab] = useState<string>("overview");

  const stats = useMemo(() => {
    const earnings = bookings.filter((b) => b.status === "completed").reduce((a, b) => a + Number(b.price), 0);
    const upcoming = bookings.filter((b) =>
      ["pending", "accepted", "confirmed", "on_the_way", "arriving", "reached", "started", "in_progress"].includes(b.status),
    ).length;
    const completed = bookings.filter((b) => b.status === "completed").length;
    return { earnings, upcoming, completed, total: bookings.length };
  }, [bookings]);

  const proStats = useMemo(() => {
    const pendingCount = proBookings.filter((b) => b.status === "pending").length;
    const activeCount = proBookings.filter((b) =>
      ["accepted", "confirmed", "on_the_way", "arriving", "reached", "started", "in_progress"].includes(b.status),
    ).length;
    const completedCount = proBookings.filter((b) => b.status === "completed").length;
    const proEarnings = proBookings
      .filter((b) => b.status === "completed")
      .reduce((a, b) => a + Number(b.price), 0);
    return { pendingCount, activeCount, completedCount, proEarnings };
  }, [proBookings]);

  if (!user) {
    return <GuestDashboardCTA />;
  }

  const displayName = profile?.name || user.email?.split("@")[0] || "there";
  const incomingPending = proBookings.filter((b) => b.status === "pending").length;

  return (
    <>
      <section className="max-w-6xl mx-auto px-3 sm:px-6 w-full overflow-x-hidden">
        <div className="grid md:grid-cols-[220px_1fr] gap-4 md:gap-6">
          <aside className="md:sticky md:top-24 md:self-start">
            <div className="rounded-2xl border border-border bg-card p-4 shadow-soft">
              <div className="flex items-center gap-3 pb-4 mb-3 border-b border-border">
                <div className="w-10 h-10 rounded-2xl bg-gradient-primary text-primary-foreground grid place-items-center font-bold">
                  {displayName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-sm truncate">{displayName}</p>
                  <p className="text-[11px] text-muted-foreground truncate">{user.email}</p>
                  {isApprovedPro && (
                    <p className="text-[10px] text-primary font-bold mt-0.5">Verified Pro</p>
                  )}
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
                    {id === "incoming" && incomingPending > 0 && (
                      <span className="ml-auto text-[10px] bg-primary text-primary-foreground rounded-full px-1.5 animate-pulse">
                        {incomingPending}
                      </span>
                    )}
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

                {isApprovedPro && (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {[
                      { label: "Pending requests", value: proStats.pendingCount, Icon: Inbox, tone: "text-amber-600", bg: "bg-amber-500/10" },
                      { label: "Active jobs", value: proStats.activeCount, Icon: Briefcase, tone: "text-primary", bg: "bg-primary/10" },
                      { label: "Completed jobs", value: proStats.completedCount, Icon: TrendingUp, tone: "text-success", bg: "bg-success/10" },
                      { label: "Pro earnings", value: `₹${proStats.proEarnings.toLocaleString()}`, Icon: IndianRupee, tone: "text-success", bg: "bg-success/10" },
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
                )}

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

                {bookings.length > 0 && (
                  <div>
                    <h2 className="text-lg font-bold mb-3">Recent bookings</h2>
                    <div className="space-y-3">
                      {bookings.slice(0, 3).map((b) => (
                        <CustomerBookingCard key={b.id} booking={b} />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === "incoming" && isApprovedPro && (
              <div className="animate-[fade-up_0.3s_ease-out]">
                <div className="flex items-center justify-between mb-4">
                  <h1 className="text-2xl font-extrabold">Incoming Jobs</h1>
                  {incomingPending > 0 && (
                    <span className="text-xs bg-primary/10 text-primary font-bold px-3 py-1 rounded-full animate-pulse">
                      {incomingPending} new
                    </span>
                  )}
                </div>
                {proLoading ? (
                  <div className="space-y-3">
                    {[1, 2].map((i) => <div key={i} className="h-48 rounded-2xl bg-muted animate-pulse" />)}
                  </div>
                ) : proBookings.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center">
                    <Inbox className="w-8 h-8 mx-auto text-muted-foreground" />
                    <p className="mt-3 font-medium">No bookings yet</p>
                    <p className="text-sm text-muted-foreground">New customer requests will appear here in real time.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {proBookings.map((b) => <ProBookingCard key={b.id} booking={b} />)}
                  </div>
                )}
              </div>
            )}

            {tab === "jobs" && (
              <div className="animate-[fade-up_0.3s_ease-out]">
                <h1 className="text-2xl font-extrabold mb-4">My Bookings</h1>
                {isLoading ? (
                  <div className="space-y-3">
                    {[1, 2, 3].map((i) => <div key={i} className="h-48 rounded-2xl bg-muted animate-pulse" />)}
                  </div>
                ) : bookings.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-border bg-card p-12 text-center">
                    <Calendar className="w-8 h-8 mx-auto text-muted-foreground" />
                    <p className="mt-3 font-medium">No bookings yet</p>
                    <p className="text-sm text-muted-foreground">Book a service to get started.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {bookings.map((b) => <CustomerBookingCard key={b.id} booking={b} />)}
                  </div>
                )}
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
                {isApprovedPro && (
                  <div className="rounded-2xl border border-border bg-card p-6 mt-4 shadow-soft">
                    <p className="text-sm text-muted-foreground">Professional earnings</p>
                    <p className="text-3xl font-extrabold mt-1 text-success">₹{proStats.proEarnings.toLocaleString()}</p>
                    <p className="text-xs text-muted-foreground mt-1">Across {proStats.completedCount} completed jobs</p>
                  </div>
                )}
              </div>
            )}

            {tab === "disputes" && (
              <div className="animate-[fade-up_0.3s_ease-out]">
                <h1 className="text-2xl font-extrabold mb-4">My Reports & Disputes</h1>
                <MyDisputesList userId={user.id} />
              </div>
            )}

            {tab === "packages" && isApprovedPro && proRecord?.id && (
              <div className="animate-[fade-up_0.3s_ease-out]">
                <h1 className="text-2xl font-extrabold mb-1">Service Packages</h1>
                <p className="text-sm text-muted-foreground mb-4">
                  Offer Basic, Standard and Premium tiers. Customers see them at booking time.
                </p>
                <PackageManager professionalId={proRecord.id} />
              </div>
            )}

            {tab === "settings" && (
              <div className="animate-[fade-up_0.3s_ease-out] space-y-6">
                <h1 className="text-2xl font-extrabold">Settings</h1>
                <ProfileSettings />
                {isApprovedPro && proRecord?.id && <ProEditor proId={proRecord.id} />}
              </div>
            )}
          </div>
        </div>
      </section>
      <Footer />
    </>
  );
}

function GuestDashboardCTA() {
  const [authOpen, setAuthOpen] = useState(false);
  return (
    <>
      <section className="max-w-2xl mx-auto px-6 py-24">
        <div className="relative rounded-3xl overflow-hidden border border-border/60 shadow-float">
          <div className="absolute inset-0 bg-gradient-primary opacity-10" />
          <div className="absolute -top-24 -right-24 w-72 h-72 bg-primary/30 blur-3xl" />
          <div className="relative backdrop-blur-xl bg-card/70 p-10 text-center">
            <span className="inline-flex items-center gap-2 text-xs font-semibold bg-primary/10 text-primary rounded-full px-3 py-1.5">
              <LayoutDashboard className="w-3.5 h-3.5" /> Members only
            </span>
            <h1 className="mt-5 text-3xl font-extrabold tracking-tight">Sign in to access your dashboard</h1>
            <p className="mt-2 text-muted-foreground">
              Track bookings, chat with pros, manage your wallet, and see real-time updates — all in one place.
            </p>
            <div className="mt-6 flex flex-col sm:flex-row gap-2 justify-center">
              <button
                onClick={() => setAuthOpen(true)}
                className="h-11 px-6 rounded-xl bg-gradient-primary text-primary-foreground shadow-soft hover:shadow-float transition-all font-semibold"
              >
                Login
              </button>
              <button
                onClick={() => setAuthOpen(true)}
                className="h-11 px-6 rounded-xl border border-border bg-background hover:bg-secondary font-semibold"
              >
                Create account
              </button>
            </div>
            <p className="mt-6 text-xs text-muted-foreground">
              You can still browse professionals and prices freely without an account.
            </p>
          </div>
        </div>
      </section>
      <AuthModal open={authOpen} onOpenChange={setAuthOpen} />
      <Footer />
    </>
  );
}
