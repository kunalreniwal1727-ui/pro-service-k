import { Link } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";

export function Footer() {
  return (
    <footer className="mt-24 border-t border-border bg-surface">
      <div className="max-w-6xl mx-auto px-6 py-16 grid gap-10 md:grid-cols-4">
        <div>
          <Link to="/" className="flex items-center gap-2 font-bold text-lg">
            <span className="grid place-items-center w-8 h-8 rounded-xl bg-gradient-primary text-primary-foreground">
              <Sparkles className="w-4 h-4" />
            </span>
            ProService
          </Link>
          <p className="mt-3 text-sm text-muted-foreground max-w-xs">
            Premium home services from verified pros. Booked in seconds.
          </p>
        </div>
        {[
          { title: "Company", links: ["About", "Careers", "Press", "Blog"] },
          { title: "Services", links: ["Cleaning", "Plumbing", "Salon", "Repairs"] },
          { title: "Support", links: ["Help center", "Trust & safety", "Contact", "Refunds"] },
        ].map((c) => (
          <div key={c.title}>
            <h4 className="text-sm font-semibold mb-3">{c.title}</h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              {c.links.map((l) => (
                <li key={l}>
                  <a className="hover:text-foreground transition" href="#">{l}</a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-border">
        <div className="max-w-6xl mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
          <p>© {new Date().getFullYear()} ProService. Crafted with care.</p>
          <p>Mumbai · Bengaluru · Delhi · Pune · Chennai · Hyderabad</p>
        </div>
      </div>
    </footer>
  );
}
