import {
  createFileRoute,
  Link,
  Outlet,
  useNavigate,
  useLocation,
} from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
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
} from "lucide-react";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin")({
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
  { to: "/admin/disputes", label: "Disputes", icon: AlertTriangle },
  { to: "/admin/notifications", label: "Notifications", icon: Bell },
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
    if (!loading && (!session || !isAdmin)) {
      const t = setTimeout(() => navigate({ to: "/" }), 1500);
      return () => clearTimeout(t);
    }
  }, [loading, session, isAdmin, navigate]);

  if (loading && !timedOut) {
    return (
      <div className="min-h-screen grid place-items-center bg-[#0a0a0f] text-white/70 text-sm">
        <div className="flex flex-col items-center gap-3">
          <span className="w-6 h-6 rounded-full border-2 border-white/20 border-t-violet-400 animate-spin" />
          Verifying admin access…
        </div>
      </div>
    );
  }

  if (!session || !isAdmin || timedOut) {
    return (
      <div className="min-h-screen grid place-items-center bg-[#0a0a0f] text-white px-6">
        <div className="max-w-sm w-full text-center rounded-2xl border border-white/10 bg-[#101019] p-8">
          <div className="w-12 h-12 mx-auto rounded-xl bg-amber-500/15 text-amber-300 grid place-items-center mb-4">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <h1 className="text-lg font-semibold">
            {timedOut ? "Unable to verify admin access." : !session ? "Admin sign-in required" : "Access denied"}
          </h1>
          <p className="text-sm text-white/50 mt-2">
            {!session
              ? "Sign in with the platform owner account to access the admin portal."
              : !isAdmin
              ? "Your account does not have admin privileges."
              : "Please refresh and try again."}
          </p>
          <div className="flex gap-2 mt-6">
            <button
              onClick={() => (window.location.href = "/")}
              className="flex-1 h-10 rounded-lg bg-white/5 hover:bg-white/10 text-sm border border-white/10"
            >
              Go home
            </button>
            <button
              onClick={() => window.location.reload()}
              className="flex-1 h-10 rounded-lg bg-violet-500 hover:bg-violet-600 text-sm font-medium"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-white flex">
      {/* Sidebar */}
      <aside className="hidden md:flex w-64 flex-col border-r border-white/5 bg-[#0d0d14] sticky top-0 h-screen">
        <div className="p-5 border-b border-white/5">
          <Link to="/" className="flex items-center gap-2 font-bold">
            <span className="grid place-items-center w-8 h-8 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500">
              <Sparkles className="w-4 h-4" />
            </span>
            <span>ProService</span>
            <span className="ml-auto text-[10px] uppercase tracking-wider text-violet-300/80 bg-violet-500/10 px-2 py-0.5 rounded-full border border-violet-500/20">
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
                    ? "bg-white/[0.07] text-white border border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
                    : "text-white/60 hover:text-white hover:bg-white/[0.04]",
                )}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/5">
          <div className="flex items-center gap-3 px-2 py-2 rounded-lg bg-white/[0.03]">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 grid place-items-center text-xs font-bold">
              {(profile?.name ?? "A").charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold truncate">{profile?.name ?? "Admin"}</p>
              <p className="text-[10px] text-violet-300/80">Platform Owner</p>
            </div>
            <button
              onClick={() => {
                signOut();
                navigate({ to: "/" });
              }}
              className="text-white/50 hover:text-white p-1.5 rounded hover:bg-white/5"
              title="Sign out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 border-b border-white/5 bg-[#0d0d14]/60 backdrop-blur sticky top-0 z-10 flex items-center justify-between px-6">
          <h2 className="text-sm font-semibold text-white/80">
            {NAV.find((n) =>
              n.exact ? location.pathname === n.to : location.pathname.startsWith(n.to),
            )?.label ?? "Admin"}
          </h2>
          <div className="flex items-center gap-2 text-[11px] text-emerald-300/90">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Secure session active
          </div>
        </header>
        <main className="flex-1 p-4 sm:p-6 md:p-8 overflow-x-hidden min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
