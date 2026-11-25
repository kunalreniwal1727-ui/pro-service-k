import { Button } from "@/components/ui/button";
import {
  createFileRoute,
  Link,
  Outlet,
  useNavigate,
  useLocation,
  redirect,
} from "@tanstack/react-router";
import { verifyAdminAccess } from "@/lib/admin-access.functions";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { AuthModal } from "@/components/AuthModal";
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  CalendarDays,
  Bell,
  Settings,
  LogOut,
  Sparkles,
  AlertTriangle,
  Gift,
  TrendingUp,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: async () => {
    try {
      await verifyAdminAccess();
    } catch {
      throw redirect({ to: "/", replace: true });
    }
  },
  component: AdminLayout,
  head: () => ({
    meta: [
      { title: "Admin Portal | ProService" },
      { name: "description", content: "Manage the ProService marketplace, platform operations, and owner settings." },
      { property: "og:title", content: "Admin Portal | ProService" },
      { property: "og:description", content: "Manage the ProService marketplace, platform operations, and owner settings." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

type NavItem = { to: string; label: string; icon: typeof LayoutDashboard; exact?: boolean };
const NAV: NavItem[] = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { to: "/admin/verifications", label: "Verifications", icon: ShieldCheck },
  { to: "/admin/users", label: "Users", icon: Users },
  { to: "/admin/bookings", label: "Bookings", icon: CalendarDays },
  { to: "/admin/disputes", label: "Booking Support", icon: AlertTriangle },
  { to: "/admin/notifications", label: "Notifications", icon: Bell },
  { to: "/admin/rewards", label: "Loyalty & Rewards", icon: Gift },
  { to: "/admin/growth", label: "Growth & Operations", icon: TrendingUp },
  { to: "/admin/settings", label: "Settings", icon: Settings },
];

function AdminLayout() {
  const { isAdmin, loading, session, profile, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    if (loading) {
      const t = setTimeout(() => setTimedOut(true), 6000);
      return () => clearTimeout(t);
    }
    setTimedOut(false);
  }, [loading]);

  // Once auth is hydrated, kick non-admins out
  useEffect(() => {
    if (!loading && session && !isAdmin) {
      const t = setTimeout(() => navigate({ to: "/" }), 1500);
      return () => clearTimeout(t);
    }
  }, [loading, session, isAdmin, navigate]);

  if (loading && !timedOut) {
    return (
      <div className="min-h-screen grid place-items-center bg-surface text-muted-foreground text-sm">
        <div className="flex flex-col items-center gap-3">
          <span className="w-6 h-6 rounded-full border-2 border-border border-t-violet-400 animate-spin" />
          Verifying admin access…
        </div>
      </div>
    );
  }

  if (!loading && !session) {
    return (
      <div className="min-h-screen grid place-items-center bg-surface px-6 text-center text-sm text-muted-foreground">
        <p>Admin sign-in required.</p>
        <AuthModal open onOpenChange={() => {}} adminOnly />
      </div>
    );
  }

  if (!session || !isAdmin || timedOut) {
    return (
      <div className="min-h-screen grid place-items-center bg-surface text-foreground px-6">
        <div className="max-w-sm w-full text-center rounded-lg border border-border bg-surface p-8">
          <div className="w-12 h-12 mx-auto rounded-lg bg-warning/15 text-warning-foreground grid place-items-center mb-4">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <h1 className="text-lg font-semibold">
            {timedOut ? "Unable to verify admin access." : !session ? "Admin sign-in required" : "Access denied"}
          </h1>
          <p className="text-sm text-muted-foreground mt-2">
            {!session
              ? "Sign in with the platform owner account to access the admin portal."
              : !isAdmin
              ? "Your account does not have admin privileges."
              : "Please refresh and try again."}
          </p>
          <div className="flex gap-2 mt-6">
            <Button variant="ghost"
              onClick={() => (window.location.href = "/")}
              className="flex-1 h-10 rounded-lg bg-secondary hover:bg-secondary text-sm border border-border"
            >
              Go home
            </Button>
            <Button variant="ghost"
              onClick={() => window.location.reload()}
              className="flex-1 h-10 rounded-lg bg-primary hover:bg-primary text-sm font-medium"
            >
              Retry
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface text-foreground flex">
      {/* Sidebar */}
      <aside className="hidden md:flex w-64 flex-col border-r border-border bg-surface sticky top-0 h-screen">
        <div className="p-5 border-b border-border">
          <Link to="/" className="flex items-center gap-2 font-bold">
            <span className="grid place-items-center w-8 h-8 rounded-lg bg-primary">
              <Sparkles className="w-4 h-4" />
            </span>
            <span>ProService</span>
            <span className="ml-auto text-[10px] uppercase tracking-normalr text-primary bg-primary/10 px-2 py-0.5 rounded-full border border-primary/20">
              Admin
            </span>
          </Link>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV.map((item) => {
            const active = item.exact
              ? location.pathname === item.to
              : location.pathname.startsWith(item.to);
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all",
                  active
                    ? "bg-secondary text-foreground border border-border shadow-soft"
                    : "text-muted-foreground hover:text-foreground hover:bg-secondary",
                )}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-border">
          <div className="flex items-center gap-3 px-2 py-2 rounded-lg bg-secondary">
            <div className="w-8 h-8 rounded-full bg-primary grid place-items-center text-xs font-bold">
              {(profile?.name ?? "A").charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold truncate">{profile?.name ?? "Admin"}</p>
              <p className="text-[10px] text-primary">Platform Owner</p>
            </div>
            <Button variant="ghost"
              onClick={() => {
                void signOut();
              }}
              className="text-muted-foreground hover:text-foreground p-1.5 rounded hover:bg-secondary"
              title="Sign out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 border-b border-border bg-surface backdrop-blur sticky top-0 z-10 flex items-center justify-between px-6">
          <h2 className="text-sm font-semibold text-muted-foreground">
            {NAV.find((n) =>
              n.exact ? location.pathname === n.to : location.pathname.startsWith(n.to),
            )?.label ?? "Admin"}
          </h2>
          <div className="flex items-center gap-2 text-[11px] text-success">
            <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
            Secure session active
          </div>
        </header>
        <main className="admin-content min-w-0 flex-1 overflow-x-hidden p-4 sm:p-6 md:p-8">
          <nav aria-label="Admin pages" className="mb-5 flex max-w-full flex-nowrap gap-2 overflow-x-auto pb-2 scrollbar-hide md:hidden">{NAV.map(item => <Button key={item.to} asChild variant="outline" size="sm" className="shrink-0"><Link to={item.to}><item.icon className="h-4 w-4" />{item.label}</Link></Button>)}</nav>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
