import { Link, useLocation } from "@tanstack/react-router";
import { Home, Search, CalendarDays, UserRound, BriefcaseBusiness } from "lucide-react";
import { useAuth } from "@/lib/auth";

export function MobileNav() {
  const location = useLocation();
  const { proStatus } = useAuth();
  const showBecomePro = proStatus === "none" || proStatus === "rejected";
  const items = [
    { to: "/", label: "Home", Icon: Home },
    { to: "/services", label: "Services", Icon: Search },
    { to: "/dashboard", label: "Bookings", Icon: CalendarDays },
    showBecomePro ? { to: "/become-pro", label: proStatus === "rejected" ? "Reapply" : "Become Pro", Icon: BriefcaseBusiness } : { to: "/dashboard", label: "Profile", Icon: UserRound },
  ];
  return <nav aria-label="Mobile navigation" className="safe-bottom fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-border bg-surface md:hidden">{items.map(({ to, label, Icon }, index) => <Link key={`${to}-${index}`} to={to} className={`flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 px-1 text-[10px] font-semibold ${location.pathname === to ? "text-primary" : "text-muted-foreground"}`}><Icon className="h-5 w-5 shrink-0" /><span>{label}</span></Link>)}</nav>;
}
