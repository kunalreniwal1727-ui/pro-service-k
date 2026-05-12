import { Link, useLocation } from "@tanstack/react-router";
import { Home, Search, Calendar, User } from "lucide-react";

const items = [
  { to: "/", label: "Home", Icon: Home },
  { to: "/services", label: "Search", Icon: Search },
  { to: "/dashboard", label: "Bookings", Icon: Calendar },
  { to: "/become-pro", label: "Profile", Icon: User },
];

export function MobileNav() {
  const loc = useLocation();
  return (
    <nav className="md:hidden fixed bottom-3 inset-x-3 z-50 glass rounded-2xl border border-border/60 shadow-float px-2 py-1.5 grid grid-cols-4 gap-1">
      {items.map(({ to, label, Icon }) => {
        const active = loc.pathname === to;
        return (
          <Link
            key={to}
            to={to}
            className={`flex flex-col items-center gap-0.5 py-2 rounded-xl text-[11px] font-medium transition ${
              active
                ? "text-primary bg-primary/10"
                : "text-muted-foreground hover:text-foreground"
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
