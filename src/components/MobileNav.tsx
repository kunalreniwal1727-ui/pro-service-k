import { Link, useLocation } from "@tanstack/react-router";
import { Home, Search, Calendar, User, Briefcase } from "lucide-react";
import { useAuth } from "@/lib/auth";

export function MobileNav() {
  const loc = useLocation();
  const { proStatus } = useAuth();
  const showBecomePro = proStatus === "none" || proStatus === "rejected";

  const items = [
    { to: "/", label: "Home", Icon: Home },
    { to: "/services", label: "Search", Icon: Search },
    { to: "/dashboard", label: "Bookings", Icon: Calendar },
    showBecomePro
      ? { to: "/become-pro", label: proStatus === "rejected" ? "Reapply" : "Become Pro", Icon: Briefcase }
      : { to: "/dashboard", label: "Profile", Icon: User },
  ];

  return (
    <nav
      className="md:hidden fixed inset-x-3 z-50 glass rounded-2xl border border-border/60 shadow-float px-2 py-1.5 grid grid-cols-4 gap-1"
      style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)" }}
    >
      {items.map(({ to, label, Icon }, idx) => {
        const active = loc.pathname === to;
        return (
          <Link
            key={`${to}-${idx}`}
            to={to}
            className={`flex flex-col items-center gap-0.5 py-2 rounded-xl text-[11px] font-medium transition ${
              active ? "text-primary bg-primary/10" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Icon className={`w-5 h-5 ${active ? "stroke-[2.5]" : ""}`} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
